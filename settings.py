"""Standalone settings. Trust only an explicitly configured HTTPS origin."""
import os
from pathlib import Path
from urllib.parse import urlsplit

ROOT=Path(__file__).resolve().parent
PORT=int(os.environ.get('PORT','8621'))
HOST=os.environ.get('BIND_HOST','127.0.0.1')
STORE=Path(os.environ.get('SAIG_DATA',ROOT/'runtime')).resolve()
PUBLIC=os.environ.get('PUBLIC_BASE_URL','').rstrip('/')
if PUBLIC:
    parts=urlsplit(PUBLIC)
    if (parts.scheme!='https' or not parts.hostname or parts.username is not None or
        parts.path or parts.query or parts.fragment or PUBLIC!='https://'+parts.netloc):
        raise SystemExit('PUBLIC_BASE_URL 必须是独立的 HTTPS 源地址，不带路径或凭据')
LOCAL=f'http://127.0.0.1:{PORT}'
ORIGINS={f'127.0.0.1:{PORT}':LOCAL,f'localhost:{PORT}':f'http://localhost:{PORT}'}
if PUBLIC:ORIGINS[parts.netloc]=PUBLIC
DB=STORE/'store.sqlite'
REVISION=9
