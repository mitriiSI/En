"""Password-based entry, learning materials, traffic statistics and the server fund."""
import hashlib
import hmac
import ipaddress
import json
import os
import re
import secrets
import sqlite3
import threading
import time
from datetime import datetime, timedelta
from contextlib import closing
from decimal import Decimal, InvalidOperation
from pathlib import Path
from urllib.parse import urlencode, urlsplit
from zoneinfo import ZoneInfo

import maxminddb
from flask import Flask, Response, abort, g, jsonify, redirect, request, send_from_directory, stream_with_context
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from werkzeug.security import check_password_hash
from funding import UNITS, allocated_total, equivalents, parse_date, period, period_cost
from ai_client import GatewayError, call as ai_call, stream as ai_stream
from workspace import CONTENT_LIMIT, HOME, MATERIALS, PUBLISH, SCHEMA as WORKSPACE_SCHEMA, register_workspace, workspace_path
from presentation_files import API as PRESENTATION_FILES_API, MAX_FILE_SIZE, SCHEMA as PRESENTATION_FILES_SCHEMA, register_presentation_files

SESSION_COOKIE = '__Host-mitii_entry'
BROWSER_COOKIE = '__Host-mitii_browser'
CHALLENGE_COOKIE = '__Host-mitii_challenge'
FUND_COOKIE = '__Host-mitii_fund'
REMEMBER = 5 * 365 * 24 * 3600
TOKEN = re.compile(r'^[A-Za-z0-9_-]{20,100}$')
# Safari also discovers Home Screen artwork at these conventional root URLs.
# Each alias serves the same PNG; no duplicate image files are needed.
BRANDING_ALIASES = {
    '/apple-touch-icon.png': 'icons/apple-touch-icon.png',
    '/apple-touch-icon-precomposed.png': 'icons/apple-touch-icon.png',
    '/apple-touch-icon-180x180.png': 'icons/apple-touch-icon.png',
    '/apple-touch-icon-180x180-precomposed.png': 'icons/apple-touch-icon.png',
}
BRANDING_PATHS = frozenset(BRANDING_ALIASES) | {
    '/manifest.webmanifest', '/icons/icon.svg', '/icons/favicon.png',
    '/icons/apple-touch-icon.png', '/icons/icon-192.png', '/icons/icon-512.png',
}
SCHEMA = '''
CREATE TABLE IF NOT EXISTS sessions (
 token TEXT PRIMARY KEY, browser TEXT NOT NULL, version TEXT NOT NULL,
 csrf TEXT NOT NULL, created REAL NOT NULL, expires REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS login_attempts (ip TEXT NOT NULL, created REAL NOT NULL);
CREATE INDEX IF NOT EXISTS attempts_time ON login_attempts(ip, created);
CREATE TABLE IF NOT EXISTS visits (
 id INTEGER PRIMARY KEY, browser TEXT NOT NULL, started REAL NOT NULL,
 last_seen REAL NOT NULL, country TEXT NOT NULL, city TEXT NOT NULL,
 source TEXT NOT NULL, device TEXT NOT NULL, browser_name TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS visits_browser ON visits(browser, last_seen);
CREATE INDEX IF NOT EXISTS visits_started ON visits(started);
CREATE TABLE IF NOT EXISTS pageviews (
 event TEXT PRIMARY KEY, visit INTEGER NOT NULL REFERENCES visits(id),
 path TEXT NOT NULL, title TEXT NOT NULL, created REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS pageviews_time ON pageviews(created);
CREATE TABLE IF NOT EXISTS fund_settings (
 id INTEGER PRIMARY KEY CHECK (id=1), title TEXT NOT NULL,
 target INTEGER NOT NULL CHECK (target>=0), note TEXT NOT NULL,
 updated REAL NOT NULL
);
INSERT OR IGNORE INTO fund_settings (id,title,target,note,updated) VALUES (1, 'На содержание сервера', 0, '', 0);
CREATE TABLE IF NOT EXISTS contributions (
 id INTEGER PRIMARY KEY, amount INTEGER NOT NULL CHECK (amount>0),
 note TEXT NOT NULL, created REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS ai_usage (browser TEXT NOT NULL, created REAL NOT NULL);
CREATE INDEX IF NOT EXISTS ai_usage_browser ON ai_usage(browser,created);
'''


def create_app(test_config=None):
    app = Flask(__name__, static_folder=None)
    app.config.update(
        PUBLIC_ROOT=os.environ.get('MITII_PUBLIC_ROOT', '/srv/public'),
        AUTH_FILE=os.environ.get('MITII_AUTH_FILE', '/run/mitii/auth.json'),
        DATABASE=os.environ.get('MITII_DATABASE', '/var/lib/mitii/site.sqlite3'),
        PRESENTATION_FILES_DIR=os.environ.get('MITII_PRESENTATION_FILES_DIR'),
        GEOIP_FILE=os.environ.get('MITII_GEOIP_FILE', '/geoip/city.mmdb'),
        PUBLIC_ORIGIN=os.environ.get('MITII_ORIGIN', 'https://mitii.ru'),
        TIMEZONE=os.environ.get('MITII_TIMEZONE', 'Europe/Moscow'),
        MAX_CONTENT_LENGTH=16 * 1024,
        TRUSTED_HOSTS=['mitii.ru', 'www.mitii.ru', 'localhost', '127.0.0.1', 'mitii-stage'],
    )
    if test_config:
        app.config.update(test_config)
    if not app.config['PRESENTATION_FILES_DIR']:
        app.config['PRESENTATION_FILES_DIR'] = str(Path(app.config['DATABASE']).parent / 'presentation-files')
    timezone = ZoneInfo(app.config['TIMEZONE'])
    login_lock = threading.Lock()
    geoip = None
    if Path(app.config['GEOIP_FILE']).is_file():
        geoip = maxminddb.open_database(app.config['GEOIP_FILE'])
    Path(app.config['DATABASE']).parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(app.config['DATABASE'])) as connection:
        connection.execute('PRAGMA journal_mode=WAL')
        connection.executescript(SCHEMA)
        connection.executescript(WORKSPACE_SCHEMA)
        connection.executescript(PRESENTATION_FILES_SCHEMA)
        additions = {
            'fund_settings': {'budget_mode': "TEXT NOT NULL DEFAULT 'manual'", 'rate': 'INTEGER NOT NULL DEFAULT 0',
                              'rate_unit': "TEXT NOT NULL DEFAULT 'month'", 'period_start': "TEXT NOT NULL DEFAULT ''",
                              'period_end': "TEXT NOT NULL DEFAULT ''"},
            'contributions': {'received_on': "TEXT NOT NULL DEFAULT ''", 'period_start': "TEXT NOT NULL DEFAULT ''",
                              'period_end': "TEXT NOT NULL DEFAULT ''"},
        }
        for table, columns in additions.items():
            existing = {row[1] for row in connection.execute('PRAGMA table_info(' + table + ')')}
            for name, definition in columns.items():
                if name not in existing:
                    connection.execute('ALTER TABLE ' + table + ' ADD COLUMN ' + name + ' ' + definition)
        connection.commit()

    def config():
        return json.loads(Path(app.config['AUTH_FILE']).read_text())

    def digest(value):
        return hashlib.sha256(value.encode()).hexdigest()

    def serializer(purpose):
        return URLSafeTimedSerializer(config()['signing_secret'], salt=purpose)

    def database():
        if 'database' not in g:
            g.database = sqlite3.connect(app.config['DATABASE'], timeout=10)
            g.database.row_factory = sqlite3.Row
            g.database.execute('PRAGMA foreign_keys=ON')
        return g.database

    @app.teardown_appcontext
    def close_database(error):
        connection = g.pop('database', None)
        if connection is not None:
            if error is None:
                connection.commit()
            else:
                connection.rollback()
            connection.close()

    def cookie(response, name, value, age=REMEMBER):
        response.set_cookie(name, value, max_age=age, secure=True, httponly=True,
                            samesite='Lax', path='/')

    def remove_cookie(response, name):
        response.delete_cookie(name, path='/', secure=True, httponly=True, samesite='Lax')

    def text(value, length=160):
        return re.sub(r'[\x00-\x1f\x7f]', '', str(value or ''))[:length].strip()

    def body():
        value = request.get_json(silent=True)
        if not isinstance(value, dict):
            abort(400, description='Некорректный запрос.')
        return value

    def fund_access():
        if g.get('fund_service'):
            return True
        token = request.cookies.get(FUND_COOKIE, '')
        if not token:
            return False
        try:
            value = serializer('fund-editor').loads(token, max_age=REMEMBER)
            return hmac.compare_digest(value['version'], config()['fund_key_hash'])
        except (BadSignature, SignatureExpired, KeyError, TypeError):
            return False

    def require_fund_access():
        if not fund_access():
            abort(403, description='Для изменения сбора нужна личная ссылка владельца.')

    def account_hashes(settings):
        hashes = {'owner': settings['password_hash']}
        if settings.get('workspace_password_hash'):
            hashes['workspace'] = settings['workspace_password_hash']
        return hashes

    def ip_address():
        # This service has no published port. Caddy overwrites this header.
        candidate = request.headers.get('X-Real-IP', request.remote_addr or '')
        try:
            return str(ipaddress.ip_address(candidate))
        except ValueError:
            return '0.0.0.0'

    def private_id(value):
        return hmac.new(config()['analytics_salt'].encode(), value.encode(), 'sha256').hexdigest()

    def error_response(message, status):
        response = jsonify(error=message)
        response.status_code = status
        return response

    @app.before_request
    def guard():
        g.entry = None
        g.account = None
        if request.path == PRESENTATION_FILES_API and request.method == 'POST':
            request.max_content_length = MAX_FILE_SIZE
        if request.path == '/api/ai/chat':
            request.max_content_length = 128 * 1024
        if request.path == PUBLISH and request.method == 'POST':
            request.max_content_length = CONTENT_LIMIT
            return None  # This endpoint checks its own publication key instead of a browser cookie.
        public = request.path in ('/login', '/auth/login.js', '/auth/login.css',
                                  '/api/auth/bootstrap', '/api/auth/login', '/sw.js', '/healthz')
        public = public or request.path in BRANDING_PATHS
        if any(part.startswith('.') for part in request.path.split('/') if part):
            abort(404)
        if request.path.startswith('/server/') or request.path == '/server':
            abort(404)
        if request.path.startswith('/api/fund/service'):
            # Server-to-server access for the linked Midiary SPA; never reachable from the public site.
            offered = request.headers.get('X-Fund-Service', '')
            expected = config().get('service_key_hash', '')
            if request.headers.get('X-Real-IP') or request.headers.get('X-Forwarded-For') or not expected \
                    or not hmac.compare_digest(digest(offered), expected):
                abort(404)
            g.fund_service = True
            return None
        token = request.cookies.get(SESSION_COOKIE, '')
        if TOKEN.fullmatch(token):
            row = database().execute('SELECT * FROM sessions WHERE token=? AND expires>?',
                                     (digest(token), time.time())).fetchone()
            if row is not None:
                for account, password_hash in account_hashes(config()).items():
                    if hmac.compare_digest(row['version'], digest(password_hash)):
                        g.entry = dict(row)
                        g.account = account
                        break
        is_workspace = workspace_path(request.path)
        if not public and g.entry is None:
            if request.path.startswith('/api/'):
                return error_response('Введи пароль, чтобы продолжить.', 401)
            if request.path in ('/', '/index.html', HOME, HOME + '/') or request.path.endswith('.html'):
                destination = request.path
                if request.query_string:
                    destination += '?' + request.query_string.decode('utf-8', errors='ignore')
                return redirect('/login?' + urlencode({'next': destination}), code=302)
            return error_response('Для загрузки материала нужен вход.', 401)
        if not public and g.account == 'workspace' and not is_workspace:
            if request.path in ('/', '/index.html'):
                return redirect(HOME + '/')
            if request.path not in ('/api/me', '/api/auth/logout'):
                abort(403, description='Этот раздел доступен в кабинете Митя 2008.')
        if is_workspace and g.account == 'owner':
            if request.path in (HOME, HOME + '/'):
                return redirect('/')
            abort(403, description='Войди с паролем второго кабинета.')
        if request.method in ('POST', 'PUT', 'PATCH', 'DELETE'):
            if request.headers.get('Origin') != app.config['PUBLIC_ORIGIN']:
                abort(403, description='Открой сайт в своей вкладке и повтори действие.')
            if not request.is_json and not (request.path == PRESENTATION_FILES_API and request.method == 'POST'):
                abort(415, description='Ожидается JSON.')
            if request.path != '/api/auth/login':
                if not g.entry:
                    return error_response('Введи пароль, чтобы продолжить.', 401)
                csrf = request.headers.get('X-CSRF-Token', '')
                if not TOKEN.fullmatch(csrf) or not hmac.compare_digest(csrf, g.entry['csrf']):
                    abort(403, description='Обнови страницу и повтори действие.')
        if request.path == MATERIALS or request.path.startswith(MATERIALS + '/'):
            request.max_content_length = CONTENT_LIMIT

    @app.after_request
    def headers(response):
        response.headers['X-Content-Type-Options'] = 'nosniff'
        response.headers['Referrer-Policy'] = 'same-origin'
        response.headers['Permissions-Policy'] = 'camera=(), microphone=(self), geolocation=()'
        if request.path in BRANDING_PATHS:
            response.headers['X-Mitii-Auth'] = 'public'
        elif g.get('account') == 'workspace':
            response.headers['X-Mitii-Auth'] = 'workspace'
        else:
            response.headers['X-Mitii-Auth'] = 'authenticated' if g.get('entry') else 'login'
        if request.path in BRANDING_PATHS:
            response.headers['Cache-Control'] = 'public, no-cache'
        elif request.path.startswith('/api/') or request.path == '/login' or workspace_path(request.path) or g.get('account') == 'workspace':
            response.headers['Cache-Control'] = 'no-store'
        else:
            response.headers['Cache-Control'] = 'private, no-cache'
        if response.status_code in (401, 302) and not g.get('entry'):
            response.headers['Cache-Control'] = 'no-store'
        if request.path not in BRANDING_PATHS:
            response.headers.add('Vary', 'Cookie')
        return response

    @app.errorhandler(400)
    @app.errorhandler(403)
    @app.errorhandler(404)
    @app.errorhandler(413)
    @app.errorhandler(415)
    @app.errorhandler(409)
    @app.errorhandler(429)
    def api_error(error):
        return error_response(error.description, error.code)

    @app.get('/healthz')
    def health():
        database().execute('SELECT 1').fetchone()
        config()
        return jsonify(ok=True)

    @app.get('/login')
    def login_page():
        return send_from_directory(Path(__file__).parent / 'public', 'login.html')

    @app.get('/auth/<path:name>')
    def login_asset(name):
        if name not in ('login.js', 'login.css'):
            abort(404)
        return send_from_directory(Path(__file__).parent / 'public', name)

    @app.get('/api/auth/bootstrap')
    def bootstrap():
        nonce = secrets.token_urlsafe(32)
        response = jsonify(csrf=nonce)
        cookie(response, CHALLENGE_COOKIE, serializer('entry-challenge').dumps(nonce), age=900)
        return response

    @app.post('/api/auth/login')
    def enter():
        value = body()
        try:
            challenge = serializer('entry-challenge').loads(
                request.cookies.get(CHALLENGE_COOKIE, ''), max_age=900)
        except (BadSignature, SignatureExpired):
            abort(403, description='Обнови страницу и введи пароль ещё раз.')
        if not isinstance(value.get('csrf'), str) or not TOKEN.fullmatch(value['csrf']) or not hmac.compare_digest(challenge, value['csrf']):
            abort(403, description='Обнови страницу и введи пароль ещё раз.')
        password = value.get('password', '')
        if not isinstance(password, str) or not password or len(password) > 256:
            return error_response('Введи пароль.', 400)
        try:
            password.encode('utf-8')
        except UnicodeError:
            return error_response('Введи пароль.', 400)
        if not login_lock.acquire(timeout=2):
            response = error_response('Подожди немного и попробуй ещё раз.', 429)
            response.headers['Retry-After'] = '3'
            return response
        try:
            db, now, client_ip = database(), time.time(), private_id(ip_address())
            db.execute('DELETE FROM login_attempts WHERE created<?', (now - 900,))
            attempts = db.execute('SELECT COUNT(*) FROM login_attempts WHERE ip=? AND created>?',
                                  (client_ip, now - 600)).fetchone()[0]
            if attempts >= 8:
                response = error_response('Слишком много попыток. Попробуй через 10 минут.', 429)
                response.headers['Retry-After'] = '600'
                return response
            hashes = account_hashes(config())
            matches = [account for account, password_hash in hashes.items()
                       if check_password_hash(password_hash, password)]
            if not matches:
                db.execute('INSERT INTO login_attempts VALUES (?,?)', (client_ip, now))
                db.commit()
                return error_response('Неверный пароль. Попробуй ещё раз.', 401)
            account = matches[0]
            db.execute('DELETE FROM login_attempts WHERE ip=?', (client_ip,))
            db.execute('DELETE FROM sessions WHERE expires<?', (now,))
            previous = request.cookies.get(SESSION_COOKIE, '')
            if previous:
                db.execute('DELETE FROM sessions WHERE token=?', (digest(previous),))
            browser = request.cookies.get(BROWSER_COOKIE, '')
            if not TOKEN.fullmatch(browser):
                browser = secrets.token_urlsafe(32)
            token, csrf = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
            db.execute('INSERT INTO sessions VALUES (?,?,?,?,?,?)',
                       (digest(token), private_id(browser), digest(hashes[account]), csrf, now, now + REMEMBER))
            db.commit()
            response = jsonify(ok=True, account=account)
            cookie(response, SESSION_COOKIE, token)
            cookie(response, BROWSER_COOKIE, browser)
            remove_cookie(response, CHALLENGE_COOKIE)
            if account == 'workspace':
                remove_cookie(response, FUND_COOKIE)
            return response
        finally:
            login_lock.release()

    @app.post('/api/auth/logout')
    def leave():
        database().execute('DELETE FROM sessions WHERE token=?', (g.entry['token'],))
        database().commit()
        response = jsonify(ok=True)
        remove_cookie(response, SESSION_COOKIE)
        remove_cookie(response, FUND_COOKIE)
        return response

    @app.get('/api/me')
    def me():
        return jsonify(csrf=g.entry['csrf'], account=g.account,
                       can_manage_fund=g.account == 'owner' and fund_access())

    register_workspace(app, database, body, config)
    register_presentation_files(app, database)

    @app.get('/api/offline/manifest')
    def offline_manifest():
        # Только учебный сайт владельца; второй кабинет имеет отдельные данные.
        if g.account != 'owner':
            abort(403)
        root = Path(app.config['PUBLIC_ROOT'])
        paths = [root / 'index.html', root / 'manifest.webmanifest']
        for name in ('content', 'data', 'lib', 'icons', 'media/upravlenie-cases'):
            directory = root / name
            if directory.is_dir():
                paths.extend(p for p in directory.rglob('*') if p.is_file() and not p.is_symlink()
                             and p.suffix.lower() not in ('.mp4', '.webm', '.mov', '.mp3', '.wav'))
        paths = sorted((p for p in paths if p.is_file()), key=lambda p: p.as_posix())
        stamp = hashlib.sha256()
        urls, notes = [], 0
        for path in paths:
            relative = path.relative_to(root).as_posix()
            stat = path.stat()
            stamp.update((relative + ':' + str(stat.st_size) + ':' + str(stat.st_mtime_ns) + '\n').encode())
            urls.append('/' + relative)
            if relative.startswith('content/') and path.suffix.lower() == '.md':
                notes += 1
        return jsonify(revision=stamp.hexdigest(), files=urls, notes=notes)


    def location():
        address = ip_address()
        if geoip and ipaddress.ip_address(address).is_global:
            value = geoip.get(address) or {}
            country = value.get('country', {}).get('names', {})
            city = value.get('city', {}).get('names', {})
            return text(country.get('ru') or country.get('en') or 'Не определено'), text(city.get('ru') or city.get('en') or '')
        return 'Не определено', ''

    def device():
        ua = request.headers.get('User-Agent', '').lower()
        kind = 'Планшет' if ('ipad' in ua or ('android' in ua and 'mobile' not in ua)) else 'Телефон' if ('mobile' in ua or 'iphone' in ua) else 'Компьютер'
        browser = 'Edge' if 'edg/' in ua else 'Firefox' if 'firefox/' in ua else 'Chrome' if 'chrome/' in ua or 'crios/' in ua else 'Safari' if 'safari/' in ua else 'Другой'
        return kind, browser

    @app.post('/api/visit')
    def visit():
        value, db, now = body(), database(), time.time()
        browser = g.entry['browser']
        row = db.execute('SELECT id FROM visits WHERE browser=? AND last_seen>? ORDER BY last_seen DESC LIMIT 1',
                         (browser, now - 1800)).fetchone()
        if row:
            visit_id = row['id']
            db.execute('UPDATE visits SET last_seen=? WHERE id=?', (now, visit_id))
        else:
            country, city = location()
            kind, name = device()
            source = 'Прямой переход'
            try:
                referrer = urlsplit(str(value.get('referrer', ''))[:1000]).hostname
                if referrer and referrer not in ('mitii.ru', 'www.mitii.ru', 'localhost'):
                    source = text(referrer.lower(), 160)
            except ValueError:
                pass
            cursor = db.execute('INSERT INTO visits (browser,started,last_seen,country,city,source,device,browser_name) VALUES (?,?,?,?,?,?,?,?)',
                                (browser, now, now, country, city, source, kind, name))
            visit_id = cursor.lastrowid
        if value.get('kind') != 'heartbeat':
            event = value.get('event', '')
            if not isinstance(event, str) or not re.fullmatch(r'[A-Za-z0-9_-]{8,100}', event):
                abort(400, description='Некорректное событие.')
            path = text(value.get('path'), 300)
            if path.startswith('#/fund/'):
                path = '#/'
            if not path.startswith('/') and not path.startswith('#/'):
                path = '/'
            title = text(value.get('title'), 180) or 'Митя'
            db.execute('INSERT OR IGNORE INTO pageviews VALUES (?,?,?,?,?)', (event, visit_id, path, title, now))
        db.commit()
        return jsonify(ok=True)

    @app.get('/api/stats')
    def stats():
        try:
            days = int(request.args.get('days', 30))
        except ValueError:
            days = 30
        days = days if days in (7, 30, 90) else 30
        db, now = database(), time.time()
        today = datetime.now(timezone).date()
        first = datetime.combine(today - timedelta(days=days - 1), datetime.min.time(), tzinfo=timezone).timestamp()
        midnight = datetime.combine(today, datetime.min.time(), tzinfo=timezone).timestamp()
        totals = db.execute('SELECT COUNT(*) visits,COUNT(DISTINCT browser) visitors FROM visits WHERE started>=?', (first,)).fetchone()
        views = db.execute('SELECT COUNT(*) FROM pageviews WHERE created>=?', (first,)).fetchone()[0]
        online = db.execute('SELECT COUNT(DISTINCT browser) FROM visits WHERE last_seen>?', (now - 300,)).fetchone()[0]
        today_visits = db.execute('SELECT COUNT(*) FROM visits WHERE started>=?', (midnight,)).fetchone()[0]
        daily = {}
        for offset in range(days):
            key = (today - timedelta(days=days - 1 - offset)).isoformat()
            daily[key] = {'date': key, 'visits': 0, 'views': 0, 'visitors': set()}
        for row in db.execute('SELECT browser,started FROM visits WHERE started>=?', (first,)):
            key = datetime.fromtimestamp(row['started'], timezone).date().isoformat()
            if key in daily:
                daily[key]['visits'] += 1
                daily[key]['visitors'].add(row['browser'])
        for row in db.execute('SELECT created FROM pageviews WHERE created>=?', (first,)):
            key = datetime.fromtimestamp(row['created'], timezone).date().isoformat()
            if key in daily:
                daily[key]['views'] += 1
        for row in daily.values():
            row['visitors'] = len(row['visitors'])
        def groups(column):
            # The identifiers are fixed by the calls below, never request data.
            return [dict(row) for row in db.execute(
                'SELECT ' + column + ' label,COUNT(*) count FROM visits WHERE started>=? GROUP BY ' + column + ' ORDER BY count DESC LIMIT 8', (first,))]
        pages = [dict(row) for row in db.execute('SELECT title label,COUNT(*) count FROM pageviews WHERE created>=? GROUP BY title ORDER BY count DESC LIMIT 8', (first,))]
        return jsonify(days=days, totals={**dict(totals), 'views': views, 'online': online, 'today': today_visits},
                       daily=list(daily.values()), sources=groups('source'), countries=groups('country'),
                       cities=groups("CASE WHEN city='' THEN country ELSE city END"),
                       devices=groups('device'), pages=pages, geolocation=bool(geoip))

    def fund_state(include_entries=False):
        db = database()
        settings = dict(db.execute('SELECT * FROM fund_settings WHERE id=1').fetchone())
        entries = [dict(row) for row in db.execute('SELECT * FROM contributions ORDER BY created DESC,id DESC')]
        total = allocated_total(entries, settings['period_start'], settings['period_end'], timezone)
        settings.update(total=total, complete=settings['target'] > 0 and total >= settings['target'])
        settings.pop('id', None)
        settings['rate_equivalents'] = equivalents(settings['rate'], settings['rate_unit'], settings['period_start'])
        if include_entries:
            settings['entries'] = entries[:100]
            settings['all_total'] = sum(row['amount'] for row in entries)
        return settings

    @app.get('/api/fund')
    @app.get('/api/fund/service')
    def fund():
        return jsonify(fund_state())

    @app.get('/api/ai/search')
    def ai_search():
        query = text(request.args.get('q'), 300)
        if not query:
            return jsonify(results=[])
        try:
            return jsonify(app.config.get('AI_CALL', ai_call)('search', {'query': query}))
        except GatewayError as error:
            return error_response(str(error), 502)

    @app.post('/api/ai/chat')
    def ai_chat():
        value = body()
        messages = value.get('messages')
        if not isinstance(messages, list) or not 1 <= len(messages) <= 16:
            abort(400, description='Некорректный диалог.')
        cleaned, size = [], 0
        for message in messages:
            if not isinstance(message, dict) or message.get('role') not in ('system', 'user', 'assistant') or not isinstance(message.get('content'), str):
                abort(400, description='Некорректный диалог.')
            size += len(message['content'])
            cleaned.append({'role': message['role'], 'content': message['content']})
        if size > 60000 or not size:
            abort(400, description='Диалог слишком длинный. Начни новый.')
        now, db = time.time(), database()
        db.execute('DELETE FROM ai_usage WHERE created<?', (now - 86400,))
        recent = db.execute('SELECT COUNT(*) FROM ai_usage WHERE browser=? AND created>?', (g.entry['browser'], now - 60)).fetchone()[0]
        if recent >= 10:
            return error_response('Подожди минуту.', 429)
        db.execute('INSERT INTO ai_usage VALUES (?,?)', (g.entry['browser'], now))
        db.commit()
        model = value.get('model')
        payload = {'messages': cleaned}
        if isinstance(model, str) and len(model) <= 60:
            payload['model'] = model
        if value.get('stream') is True:
            events = app.config.get('AI_STREAM', ai_stream)(payload)
            try:
                first = next(events)
            except StopIteration:
                first = b''
            except GatewayError as error:
                return error_response(str(error), 502)

            def relay():
                yield first
                try:
                    yield from events
                except GatewayError as error:
                    yield ('data: ' + json.dumps({'error': str(error)}, ensure_ascii=False) + '\n\n').encode()
            return Response(stream_with_context(relay()), mimetype='text/event-stream',
                            headers={'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no', 'Content-Encoding': 'identity'})
        try:
            return jsonify(app.config.get('AI_CALL', ai_call)('chat', payload))
        except GatewayError as error:
            return error_response(str(error), 502)

    @app.get('/api/ai/models')
    def ai_models():
        try:
            return jsonify(app.config.get('AI_CALL', ai_call)('models', {}))
        except GatewayError as error:
            return error_response(str(error), 502)

    @app.post('/api/fund/access')
    def unlock_fund():
        key = body().get('key', '')
        if not isinstance(key, str) or len(key) > 150 or not hmac.compare_digest(digest(key), config()['fund_key_hash']):
            abort(403, description='Личная ссылка недействительна.')
        response = jsonify(ok=True)
        cookie(response, FUND_COOKIE, serializer('fund-editor').dumps({'version': config()['fund_key_hash']}))
        return response

    def amount(value, allow_zero=False):
        try:
            result = Decimal(str(value).replace(',', '.'))
        except (InvalidOperation, ValueError):
            abort(400, description='Введи сумму в рублях, например 1000 или 150,50.')
        if not result.is_finite() or result < 0 or result > 100000000 or result.as_tuple().exponent < -2:
            abort(400, description='Введи корректную сумму с точностью до копеек.')
        cents = int(result * 100)
        if not allow_zero and cents == 0:
            abort(400, description='Сумма должна быть больше нуля.')
        return cents

    @app.get('/api/fund/manage')
    @app.get('/api/fund/service/manage')
    def manage_fund():
        require_fund_access()
        return jsonify(fund_state(include_entries=True))

    @app.put('/api/fund/settings')
    @app.put('/api/fund/service/settings')
    def fund_settings():
        require_fund_access()
        value = body()
        title = text(value.get('title'), 100)
        if not title:
            abort(400, description='Введи название сбора.')
        previous = dict(database().execute('SELECT * FROM fund_settings WHERE id=1').fetchone())
        mode = value.get('budget_mode', previous['budget_mode'])
        unit = value.get('rate_unit', previous['rate_unit'])
        if mode not in ('manual', 'tariff') or unit not in UNITS:
            abort(400, description='Проверь способ расчёта.')
        start = value.get('period_start', previous['period_start']) or ''
        end = value.get('period_end', previous['period_end']) or ''
        rate = amount(value.get('rate', str(Decimal(previous['rate']) / 100)), allow_zero=True)
        try:
            period(start, end, required=mode == 'tariff')
            if mode == 'tariff':
                if not rate:
                    raise ValueError('Укажи стоимость сервера.')
                target = period_cost(rate, unit, start, end)
                if target > 10000000000:
                    raise ValueError('Слишком большая сумма.')
            else:
                target = amount(value.get('target', previous['target'] / 100), allow_zero=True)
        except ValueError as error:
            abort(400, description=str(error))
        note = str(value.get('note', ''))[:800].strip()
        database().execute('UPDATE fund_settings SET title=?,target=?,note=?,updated=?,budget_mode=?,rate=?,rate_unit=?,period_start=?,period_end=? WHERE id=1',
                           (title, target, note, time.time(), mode, rate, unit, start, end))
        database().commit()
        return jsonify(fund_state(include_entries=True))

    @app.post('/api/fund/contributions')
    @app.post('/api/fund/service/contributions')
    def add_contribution():
        require_fund_access()
        value = body()
        settings = dict(database().execute('SELECT * FROM fund_settings WHERE id=1').fetchone())
        start = value.get('period_start', settings['period_start']) or ''
        end = value.get('period_end', settings['period_end']) or ''
        received = value.get('received_on') or datetime.now(timezone).date().isoformat()
        try:
            period(start, end)
            parse_date(received)
        except ValueError as error:
            abort(400, description=str(error))
        database().execute('INSERT INTO contributions (amount,note,created,received_on,period_start,period_end) VALUES (?,?,?,?,?,?)',
                           (amount(value.get('amount')), text(value.get('note'), 150), time.time(), received, start, end))
        database().commit()
        return jsonify(fund_state(include_entries=True)), 201

    @app.delete('/api/fund/contributions/<int:entry_id>')
    @app.delete('/api/fund/service/contributions/<int:entry_id>')
    def delete_contribution(entry_id):
        require_fund_access()
        cursor = database().execute('DELETE FROM contributions WHERE id=?', (entry_id,))
        if not cursor.rowcount:
            abort(404, description='Поступление не найдено.')
        database().commit()
        return jsonify(fund_state(include_entries=True))

    @app.get('/')
    @app.get('/<path:name>')
    def content(name='index.html'):
        if workspace_path(request.path):
            abort(404)
        root = Path(app.config['PUBLIC_ROOT'])
        name = BRANDING_ALIASES.get('/' + name, name)
        candidate = root / name
        if candidate.is_dir():
            if not request.path.endswith('/'):
                return redirect(request.path + '/', code=308)
            name = name.rstrip('/') + '/index.html'
        if name == 'presentations/vneshnyaya-politika-rossii-nachalo-xx.pptx':
            return send_from_directory(root, name, conditional=True, as_attachment=True,
                                       download_name='Презентация_Внешняя_политика_России_начала_XX_века.pptx')
        return send_from_directory(root, name, conditional=True)

    return app
