import os
from contextlib import asynccontextmanager
from typing import Optional, Literal
from fastapi import FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel

import excel_manager

@asynccontextmanager
async def lifespan(app: FastAPI):
    excel_manager.ensure_workbook()
    yield

app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

StatusEnum = Literal["Applied", "Under Review", "Interview / Next Stage", "Accepted", "Rejected", "Withdrawn"]

class EntryCreate(BaseModel):
    company: str
    status: StatusEnum = "Applied"
    applied_date: Optional[str] = None
    role: Optional[str] = None
    notes: Optional[str] = None

class EntryUpdate(BaseModel):
    company: Optional[str] = None
    status: Optional[StatusEnum] = None
    applied_date: Optional[str] = None
    role: Optional[str] = None
    notes: Optional[str] = None

# ── REST API Routes ──────────────────────────────────────────

@app.get("/entries")
def get_entries():
    return excel_manager.read_all_entries()

@app.post("/entries", status_code=status.HTTP_201_CREATED)
def create_entry(entry: EntryCreate):
    new_entry = excel_manager.add_entry(
        company=entry.company,
        applied_date=entry.applied_date,
        role=entry.role,
        status=entry.status,
        notes=entry.notes
    )
    return new_entry

@app.put("/entries/{entry_id}")
def update_entry(entry_id: str, entry: EntryUpdate):
    data = entry.model_dump(exclude_unset=True)
    updated = excel_manager.update_entry(entry_id, data)
    if not updated:
        raise HTTPException(status_code=404, detail="Entry not found")
    return updated

@app.delete("/entries/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_entry(entry_id: str):
    success = excel_manager.delete_entry(entry_id)
    if not success:
        raise HTTPException(status_code=404, detail="Entry not found")

@app.get("/autocomplete/companies")
def get_companies():
    return excel_manager.get_company_roles()

@app.get("/health")
def health_check():
    return {"locked": excel_manager.check_file_lock()}

@app.get("/download-excel")
def download_excel():
    excel_path = os.path.join("data", "applications.xlsx")
    if os.path.exists(excel_path):
        return FileResponse(
            excel_path,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            filename="applications.xlsx"
        )
    raise HTTPException(status_code=404, detail="Excel file not found")

# ── Serve Static SPA at Root ─────────────────────────────────
os.makedirs("static", exist_ok=True)
app.mount("/", StaticFiles(directory="static", html=True), name="static")
