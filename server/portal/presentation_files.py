"""Owner-managed presentation attachments, stored outside the static site."""
import os
import re
import secrets
import tempfile
import time
from pathlib import Path
from urllib.parse import unquote

from flask import abort, current_app, g, jsonify, request, send_file

API = '/api/presentations/files'
MAX_FILE_SIZE = 100 * 1024 * 1024
CHUNK_SIZE = 64 * 1024
IDENTIFIER = re.compile(r'^[a-z0-9][a-z0-9_-]{0,99}$')
FILE_ID = re.compile(r'^[0-9a-f]{32}$')
SCHEMA = '''
CREATE TABLE IF NOT EXISTS presentation_files (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, presentation TEXT NOT NULL DEFAULT '',
 size INTEGER NOT NULL, created REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS presentation_files_scope ON presentation_files(presentation, created);
'''


def register_presentation_files(app, database):
    def owner():
        if g.get('account') != 'owner':
            abort(403, description='Файлы доступны только в основном кабинете.')

    def scope(value):
        if value and not IDENTIFIER.fullmatch(value):
            abort(400, description='Не удалось определить презентацию.')
        return value

    def directory():
        path = Path(current_app.config['PRESENTATION_FILES_DIR'])
        path.mkdir(mode=0o700, parents=True, exist_ok=True)
        return path

    def record(file_id):
        if not FILE_ID.fullmatch(file_id):
            abort(404, description='Файл не найден.')
        row = database().execute('SELECT id,name,presentation,size,created FROM presentation_files WHERE id=?', (file_id,)).fetchone()
        if row is None:
            abort(404, description='Файл не найден.')
        return dict(row)

    @app.get(API)
    def presentation_files_list():
        owner()
        selected = request.args.get('presentation')
        if selected is None:
            rows = database().execute('SELECT id,name,presentation,size,created FROM presentation_files ORDER BY created DESC,id DESC').fetchall()
        else:
            rows = database().execute('SELECT id,name,presentation,size,created FROM presentation_files WHERE presentation=? ORDER BY created DESC,id DESC', (scope(selected),)).fetchall()
        return jsonify(files=[dict(row) for row in rows], max_file_size=MAX_FILE_SIZE)

    @app.post(API)
    def presentation_files_upload():
        owner()
        try:
            name = unquote(request.headers.get('X-File-Name', ''), encoding='utf-8', errors='strict')
        except (UnicodeError, ValueError):
            abort(400, description='Не удалось прочитать имя файла.')
        if (not name or name in ('.', '..') or len(name.encode('utf-8')) > 240
                or '/' in name or '\\' in name or any(ord(char) < 32 or ord(char) == 127 for char in name)):
            abort(400, description='Проверь имя файла.')
        presentation = scope(request.headers.get('X-Presentation-Id', ''))
        size = request.content_length
        if size is not None and size > MAX_FILE_SIZE:
            abort(413, description='Файл больше 100 МБ.')
        root = directory()
        file_id = secrets.token_hex(16)
        fd, temporary = tempfile.mkstemp(prefix='.upload-', dir=root)
        final = root / file_id
        moved = False
        try:
            count = 0
            with os.fdopen(fd, 'wb') as stream:
                while True:
                    chunk = request.stream.read(CHUNK_SIZE)
                    if not chunk:
                        break
                    count += len(chunk)
                    if count > MAX_FILE_SIZE:
                        abort(413, description='Файл больше 100 МБ.')
                    stream.write(chunk)
                stream.flush()
                os.fsync(stream.fileno())
            if size is not None and count != size:
                abort(400, description='Файл загружен не полностью. Попробуй ещё раз.')
            created = time.time()
            db = database()
            db.execute('INSERT INTO presentation_files (id,name,presentation,size,created) VALUES (?,?,?,?,?)',
                       (file_id, name, presentation, count, created))
            os.replace(temporary, final)
            moved = True
            db.commit()
            return jsonify(id=file_id, name=name, presentation=presentation, size=count, created=created), 201
        except BaseException:
            if moved:
                final.unlink(missing_ok=True)
            else:
                Path(temporary).unlink(missing_ok=True)
            raise

    @app.get(API + '/<file_id>')
    def presentation_files_download(file_id):
        owner()
        entry = record(file_id)
        path = directory() / file_id
        if not path.is_file():
            abort(404, description='Файл не найден.')
        return send_file(path, as_attachment=True, download_name=entry['name'],
                         mimetype='application/octet-stream', conditional=True)

    @app.delete(API + '/<file_id>')
    def presentation_files_delete(file_id):
        owner()
        record(file_id)
        db = database()
        db.execute('DELETE FROM presentation_files WHERE id=?', (file_id,))
        db.commit()
        (directory() / file_id).unlink(missing_ok=True)
        return jsonify(ok=True)
