"""Local presentation launcher. Run with Python -I -S -B; no site startup hooks.

Uses only explicitly selected environment site-packages and this app. Never adds
the BTC research src directory, invokes old scripts, or contacts Binance.
"""
from pathlib import Path
import sys,os
ROOT=Path(__file__).resolve().parent
executable=Path(sys.executable).resolve()
env_root=executable.parent.parent if executable.parent.name.lower()=='scripts' else executable.parent
site=env_root/'Lib/site-packages'
if not (site/'streamlit').is_dir():
    raise SystemExit('Streamlit tidak tersedia di environment ini. Ikuti README.md; tidak ada instalasi otomatis.')
sys.path[:0]=[str(ROOT),str(site)]
os.chdir(ROOT)
os.environ['STREAMLIT_BROWSER_GATHER_USAGE_STATS']='false'
from streamlit.web.cli import main
sys.argv=['streamlit','run',str(ROOT/'app.py'),'--server.address=127.0.0.1','--server.port=8501',
          '--server.headless=true','--browser.gatherUsageStats=false','--server.fileWatcherType=none']
if __name__=='__main__':main()
