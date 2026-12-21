"""Build with a private copy of the locked jbonsai crate to expose its pitch curve."""
import gzip
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

root = Path(__file__).resolve().parent
target = Path(os.environ.get('CARGO_TARGET_DIR',root/'target')).resolve()
env = dict(os.environ,CARGO_TARGET_DIR=str(target))
triple = 'wasm32-unknown-unknown'
subprocess.run(['cargo','fetch','--locked','--target',triple],cwd=root,check=True)
home=Path(os.environ.get('CARGO_HOME',Path.home()/'.cargo'))
with tempfile.TemporaryDirectory() as work:
    project=Path(work)
    for filename in ('Cargo.toml','Cargo.lock'):
        shutil.copy(root/filename,project)
    shutil.copytree(root/'src',project/'src')
    crate=next(home.glob('registry/src/*/jbonsai-0.4.1'))
    shutil.copytree(crate,project/'jbonsai')
    with (project/'jbonsai/src/speech.rs').open('a') as f:
        f.write('\n'+(root/'contour.rs').read_text())
    with (project/'Cargo.toml').open('a') as f:
        f.write('\n[patch.crates-io]\njbonsai = {path="jbonsai"}\n')
    subprocess.run(['cargo','build','--release','--offline','--target',triple,'-j4'],
                   cwd=project,env=env,check=True)
    wasm=target/triple/'release/narrator.wasm'
    (root.parent/'narrator.bin').write_bytes(gzip.compress(wasm.read_bytes(),6,mtime=0))
