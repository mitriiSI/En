import hashlib
import json
import tempfile
import unittest
from pathlib import Path
from urllib.parse import quote
from app import create_app
from manage import password_hash

class PresentationFilesTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.owner_password = 'test-owner-password'
        cls.workspace_password = 'test-workspace-password'
        cls.owner_hash = password_hash(cls.owner_password)
        cls.workspace_hash = password_hash(cls.workspace_password)

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        root = Path(self.temp.name)
        secret = root / 'auth.json'
        secret.write_text(json.dumps({'password_hash':self.owner_hash,'workspace_password_hash':self.workspace_hash,
            'signing_secret':'test-secret','analytics_salt':'test-salt','fund_key_hash':hashlib.sha256(b'fund').hexdigest()}))
        self.options = {'TESTING': True, 'AUTH_FILE':str(secret), 'DATABASE':str(root/'db.sqlite'),
                        'PUBLIC_ROOT':'/srv/mitii', 'GEOIP_FILE':str(root/'none.mmdb')}
        self.app = create_app(self.options)
        self.client = self.app.test_client()

    def tearDown(self): self.temp.cleanup()
    def get(self, path, client=None, **kw): return (client or self.client).get(path, base_url='https://mitii.ru', **kw)
    def login(self, password=None, client=None):
        c=client or self.client; token=self.get('/api/auth/bootstrap',c).json['csrf']
        r=c.post('/api/auth/login',json={'password':password or self.owner_password,'csrf':token},
                 base_url='https://mitii.ru',headers={'Origin':'https://mitii.ru'})
        self.assertEqual(r.status_code,200)
        return self.get('/api/me',c).json['csrf']
    def upload(self, data, name='Лекция 5.pptx', scope='glasgow', token=None, origin='https://mitii.ru', client=None):
        c=client or self.client
        token=token if token is not None else self.get('/api/me',c).json['csrf']
        return c.post('/api/presentations/files', data=data, content_type='application/octet-stream',
                      base_url='https://mitii.ru',headers={'Origin':origin,'X-CSRF-Token':token,
                      'X-File-Name':quote(name,safe=''), 'X-Presentation-Id':scope})
    def delete(self,id,token):
        return self.client.delete('/api/presentations/files/'+id, json={},base_url='https://mitii.ru',
                                  headers={'Origin':'https://mitii.ru','X-CSRF-Token':token})

    def test_owner_upload_download_scope_persistence_and_delete(self):
        token=self.login(); payload=bytes(range(256))*1025
        response=self.upload(payload,token=token);self.assertEqual(response.status_code,201)
        item=response.json;self.assertEqual(item['name'],'Лекция 5.pptx');self.assertEqual(item['size'],len(payload))
        ident=item['id'];self.assertEqual(self.get('/api/presentations/files?presentation=glasgow').json['files'][0]['id'],ident)
        self.assertEqual(self.get('/api/presentations/files?presentation=nikolaj-i').json['files'],[])
        response=self.get('/api/presentations/files/'+ident,buffered=True);self.assertEqual(response.data,payload)
        self.assertIn('attachment',response.headers['Content-Disposition']);self.assertIn('filename*=',response.headers['Content-Disposition'])
        self.assertEqual(response.headers['X-Content-Type-Options'],'nosniff')
        partial=self.get('/api/presentations/files/'+ident,headers={'Range':'bytes=1-3'},buffered=True)
        self.assertEqual(partial.status_code,206);self.assertEqual(partial.data,payload[1:4])
        again=create_app(self.options);row=again.test_client();cookie=self.client.get_cookie('__Host-mitii_entry',domain='mitii.ru').value
        row.set_cookie('__Host-mitii_entry',cookie,domain='mitii.ru',secure=True)
        self.assertEqual(self.get('/api/presentations/files/'+ident,row,buffered=True).data,payload)
        self.assertEqual(self.delete(ident,token).status_code,200);self.assertEqual(self.get('/api/presentations/files/'+ident).status_code,404)
        self.assertEqual(list((Path(self.options['DATABASE']).parent/'presentation-files').iterdir()),[])

    def test_auth_csrf_origin_and_workspace_isolation(self):
        self.assertEqual(self.get('/api/presentations/files').status_code,401)
        token=self.login();self.assertEqual(self.upload(b'data',token='bad').status_code,403)
        self.assertEqual(self.upload(b'data',token=token,origin='https://other.example').status_code,403)
        created=self.upload(b'data',token=token).json
        other=self.app.test_client();self.login(self.workspace_password,other)
        self.assertEqual(self.get('/api/presentations/files',other).status_code,403)
        self.assertEqual(self.get('/api/presentations/files/'+created['id'],other).status_code,403)
        self.assertEqual(self.get('/api/presentations/files',self.app.test_client()).status_code,401)

    def test_arbitrary_types_duplicate_names_and_invalid_fields(self):
        token=self.login()
        for name in ['Slides.PPTX','данные.неизвестное','документ.pdf','archive.zip','empty.txt']:
            self.assertEqual(self.upload(b'',name,scope='',token=token).status_code,201)
        self.assertEqual(self.upload(b'one','x.pptx',token=token).status_code,201)
        self.assertEqual(self.upload(b'two','x.pptx',token=token).status_code,201)
        self.assertEqual(len(self.get('/api/presentations/files').json['files']),7)
        for name in ['../bad.pptx','sub\\bad','bad\nname','.','x'*241]:
            self.assertEqual(self.upload(b'x',name,token=token).status_code,400)
        self.assertEqual(self.upload(b'x',scope='../bad',token=token).status_code,400)
        self.assertEqual(self.get('/api/presentations/files/../../app.py').status_code,404)
        self.assertEqual(self.get('/api/presentations/files?presentation=../bad').status_code,400)

    def test_large_binary_is_stored_and_served_by_range(self):
        token=self.login();payload=b'abcdefgh'*(20*1024*1024//8)
        result=self.upload(payload,name='large.pptx',token=token)
        self.assertEqual(result.status_code,201)
        path=Path(self.options['DATABASE']).parent/'presentation-files'/result.json['id']
        self.assertEqual(path.stat().st_size,len(payload))
        response=self.get('/api/presentations/files/'+result.json['id'],headers={'Range':'bytes=1048576-1048583'},buffered=True)
        self.assertEqual(response.status_code,206);self.assertEqual(response.data,b'abcdefgh')

    def test_oversize_is_rejected_before_body_is_read(self):
        token=self.login();r=self.client.open('/api/presentations/files',method='POST',data=b'x',
            base_url='https://mitii.ru',content_type='application/octet-stream',
            headers={'Origin':'https://mitii.ru','X-CSRF-Token':token,'X-File-Name':'big.pptx'},
            environ_overrides={'CONTENT_LENGTH':str(100*1024*1024+1)})
        self.assertEqual(r.status_code,413)
        self.assertEqual(self.get('/api/presentations/files').json['files'],[])

if __name__=='__main__':unittest.main()
