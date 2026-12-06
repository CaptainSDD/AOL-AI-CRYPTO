from pathlib import Path
import sys

ROOT=Path(__file__).resolve().parent
vendor=ROOT/".vendor"
if vendor.is_dir():
    sys.path.insert(0,str(vendor))

if __name__=="__main__":
    import uvicorn
    uvicorn.run("backend.app:app",host="127.0.0.1",port=8765)

