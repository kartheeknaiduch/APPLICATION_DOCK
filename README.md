# Application Ledger

A FastAPI backend for tracking job applications using an Excel file as the database.

## Prerequisites
- Python 3.8+

## Setup Instructions

1. Install dependencies:
```bash
pip install -r requirements.txt
```

2. Run the server:
```bash
uvicorn main:app --reload --port 8000
```

3. Open your browser:
http://localhost:8000

## Notes
- The Excel file (`data/applications.xlsx`) will be automatically created upon the first startup.
- The `static` directory will also be created and served. You can place your frontend files there.
