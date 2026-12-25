import os
from pathlib import Path
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]
load_dotenv(ROOT / ".env")
SCAN_ROOT = Path(os.getenv("SCAN_ROOT", ROOT / "data" / "scans"))
MAX_BYTES = int(os.getenv("MAX_UPLOAD_MB", "200")) * 1_000_000
