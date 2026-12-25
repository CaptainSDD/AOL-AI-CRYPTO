from pathlib import Path
import sys

ROOT=Path(__file__).resolve().parent
vendor=ROOT/".vendor"
if vendor.is_dir():
    sys.path.insert(0,str(vendor))

if __name__=="__main__":
    import os
    import uvicorn
    # Local default stays 127.0.0.1:8765; a host such as Render sets HOST and PORT.
    uvicorn.run("backend.app:app",host=os.environ.get("HOST","127.0.0.1"),port=int(os.environ.get("PORT","8765")),
                proxy_headers=True,forwarded_allow_ips=os.environ.get("FORWARDED_ALLOW_IPS","127.0.0.1"))

