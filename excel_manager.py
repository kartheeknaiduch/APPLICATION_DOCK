import os
import uuid
from datetime import datetime, date
from openpyxl import Workbook, load_workbook
from openpyxl.styles import PatternFill, Font

EXCEL_PATH = os.path.join("data", "applications.xlsx")

STATUS_STYLES = {
    "Applied": {"fill": "D9D9D9", "font": "404040"},
    "Under Review": {"fill": "BDD7EE", "font": "1F4E78"},
    "Interview / Next Stage": {"fill": "FCE4B0", "font": "7F5F00"},
    "Accepted": {"fill": "C6E0B4", "font": "375623"},
    "Rejected": {"fill": "F8CBAD", "font": "833C0C"},
    "Withdrawn": {"fill": "FFF2CC", "font": "806000"},
}

def ensure_workbook():
    os.makedirs("data", exist_ok=True)
    if not os.path.exists(EXCEL_PATH):
        wb = Workbook()
        ws = wb.active
        ws.title = "Applications"
        headers = ["ID", "S.No", "Company", "Applied Date", "Role", "Status", "Notes", "Last Updated"]
        ws.append(headers)
        
        column_widths = [36, 10, 25, 15, 25, 20, 40, 20]
        for i, width in enumerate(column_widths, 1):
            ws.column_dimensions[ws.cell(row=1, column=i).column_letter].width = width
            
        wb.save(EXCEL_PATH)

def check_file_lock():
    try:
        if os.path.exists(EXCEL_PATH):
            with open(EXCEL_PATH, 'a+'):
                pass
        return False
    except IOError:
        return True

def _apply_status_style(ws, row_num):
    status_cell = ws.cell(row=row_num, column=6)
    status = status_cell.value
    if status in STATUS_STYLES:
        style = STATUS_STYLES[status]
        status_cell.fill = PatternFill(start_color=style["fill"], end_color=style["fill"], fill_type='solid')
        status_cell.font = Font(color=style["font"])

def read_all_entries():
    if not os.path.exists(EXCEL_PATH):
        return []
        
    wb = load_workbook(EXCEL_PATH, data_only=True)
    ws = wb.active
    
    entries = []
    # Skip header
    for row in ws.iter_rows(min_row=2, values_only=True):
        if not row[0]: # Skip empty rows
            continue
            
        entry = {
            "id": row[0],
            "s_no": row[1],
            "company": row[2],
            "applied_date": row[3],
            "role": row[4],
            "status": row[5],
            "notes": row[6],
            "last_updated": row[7]
        }
        
        # Format dates
        if isinstance(entry["applied_date"], (datetime, date)):
            entry["applied_date"] = entry["applied_date"].isoformat()[:10]
        if isinstance(entry["last_updated"], (datetime, date)):
            entry["last_updated"] = entry["last_updated"].isoformat()
            
        entries.append(entry)
        
    wb.close()
    
    # Sort
    def sort_key(e):
        ad = e.get("applied_date") or "9999-99-99"
        lu = e.get("last_updated") or "9999-99-99"
        return (ad, lu)
        
    entries.sort(key=sort_key)
    
    # Reassign S.No
    for i, entry in enumerate(entries, 1):
        entry["s_no"] = i
        
    return entries

def add_entry(company, applied_date, role, status, notes):
    wb = load_workbook(EXCEL_PATH)
    ws = wb.active
    
    new_id = str(uuid.uuid4())
    now = datetime.now()
    
    # Parse applied_date — treat empty string as None
    parsed_date = None
    if applied_date and isinstance(applied_date, str) and applied_date.strip():
        try:
            parsed_date = datetime.strptime(applied_date.strip(), "%Y-%m-%d").date()
        except ValueError:
            parsed_date = None

    # Default status
    if not status:
        status = "Applied"
            
    row_num = ws.max_row + 1
    
    row_data = [new_id, "", company, parsed_date, role or "", status, notes or "", now]
    ws.append(row_data)
    
    _apply_status_style(ws, row_num)
    
    wb.save(EXCEL_PATH)
    wb.close()
    
    return {
        "id": new_id,
        "company": company,
        "applied_date": parsed_date.isoformat() if parsed_date else None,
        "role": role or "",
        "status": status,
        "notes": notes or "",
        "last_updated": now.isoformat()
    }

def update_entry(entry_id, data_dict):
    wb = load_workbook(EXCEL_PATH)
    ws = wb.active
    
    row_to_update = None
    for row in range(2, ws.max_row + 1):
        if str(ws.cell(row=row, column=1).value) == str(entry_id):
            row_to_update = row
            break
            
    if not row_to_update:
        wb.close()
        return None
        
    now = datetime.now()
    
    col_map = {
        "company": 3,
        "applied_date": 4,
        "role": 5,
        "status": 6,
        "notes": 7
    }
    
    for key, val in data_dict.items():
        if key in col_map:
            if key == "applied_date":
                if val and isinstance(val, str) and val.strip():
                    try:
                        val = datetime.strptime(val.strip(), "%Y-%m-%d").date()
                    except ValueError:
                        val = None
                else:
                    val = None
            ws.cell(row=row_to_update, column=col_map[key]).value = val
            
    ws.cell(row=row_to_update, column=8).value = now  # Last Updated
    
    _apply_status_style(ws, row_to_update)
    
    wb.save(EXCEL_PATH)
    
    # Read back updated values
    applied_date_val = ws.cell(row=row_to_update, column=4).value
    if isinstance(applied_date_val, (datetime, date)):
        applied_date_val = applied_date_val.isoformat()[:10]
    
    updated_entry = {
        "id": entry_id,
        "company": ws.cell(row=row_to_update, column=3).value or "",
        "applied_date": applied_date_val,
        "role": ws.cell(row=row_to_update, column=5).value or "",
        "status": ws.cell(row=row_to_update, column=6).value or "",
        "notes": ws.cell(row=row_to_update, column=7).value or "",
        "last_updated": now.isoformat()
    }
    
    wb.close()
    return updated_entry

def delete_entry(entry_id):
    wb = load_workbook(EXCEL_PATH)
    ws = wb.active
    
    row_to_delete = None
    for row in range(2, ws.max_row + 1):
        if str(ws.cell(row=row, column=1).value) == str(entry_id):
            row_to_delete = row
            break
            
    if row_to_delete:
        ws.delete_rows(row_to_delete)
        wb.save(EXCEL_PATH)
        wb.close()
        return True
    wb.close()
    return False

def get_company_roles():
    if not os.path.exists(EXCEL_PATH):
        return {}
        
    wb = load_workbook(EXCEL_PATH, data_only=True)
    ws = wb.active
    
    company_roles = {}
    for row in ws.iter_rows(min_row=2, values_only=True):
        company = row[2]
        role = row[4]
        if company:
            if company not in company_roles:
                company_roles[company] = []
            if role and role not in company_roles[company]:
                company_roles[company].append(role)
                
    wb.close()
    return company_roles
