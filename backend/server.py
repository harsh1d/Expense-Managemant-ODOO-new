from fastapi import FastAPI, APIRouter, HTTPException, Depends, status, UploadFile, File, Form
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from datetime import datetime, timezone, timedelta
from dotenv import load_dotenv
import os
import logging
from pathlib import Path
import uuid
import bcrypt
import jwt
import requests
import base64
from emergentintegrations.llm.chat import LlmChat, UserMessage, FileContentWithMimeType
import json

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# JWT Settings
JWT_SECRET = os.environ.get('JWT_SECRET', 'expense-tracker-secret-key')
JWT_ALGORITHM = 'HS256'
JWT_EXPIRATION_HOURS = 24

# Create the main app
app = FastAPI(title="Expense Tracker API")

# Create a router with /api prefix
api_router = APIRouter(prefix="/api")

security = HTTPBearer()

# Models
class User(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    email: str
    name: str
    role: str  # admin, manager, employee
    company_id: str
    manager_id: Optional[str] = None
    is_active: bool = True
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class UserCreate(BaseModel):
    email: str
    password: str
    name: str
    role: str = 'employee'
    manager_id: Optional[str] = None

class UserLogin(BaseModel):
    email: str
    password: str

class Company(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    currency: str
    country: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class ApprovalRule(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    company_id: str
    name: str
    threshold_amount: Optional[float] = None
    approvers: List[str]  # list of user IDs in order
    percentage_rule: Optional[int] = None  # e.g., 60 for 60%
    specific_approver: Optional[str] = None  # auto-approve if this person approves
    is_active: bool = True
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class Expense(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    employee_id: str
    company_id: str
    amount: float
    currency: str
    amount_in_company_currency: float
    category: str
    description: str
    date: datetime
    receipt_url: Optional[str] = None
    status: str = 'pending'  # pending, approved, rejected
    approval_flow: List[Dict[str, Any]] = []
    comments: List[Dict[str, Any]] = []
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class ExpenseCreate(BaseModel):
    amount: float
    currency: str
    category: str
    description: str
    date: datetime

class ApprovalAction(BaseModel):
    action: str  # approve, reject
    comment: Optional[str] = None

# Helper functions
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode('utf-8'), hashed.encode('utf-8'))

def create_jwt_token(user_id: str, email: str) -> str:
    payload = {
        'user_id': user_id,
        'email': email,
        'exp': datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRATION_HOURS)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        token = credentials.credentials
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id = payload.get('user_id')
        if not user_id:
            raise HTTPException(status_code=401, detail="Invalid token")
        
        user = await db.users.find_one({'id': user_id})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return User(**user)
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

async def get_exchange_rate(from_currency: str, to_currency: str) -> float:
    """Get exchange rate from external API"""
    if from_currency == to_currency:
        return 1.0
    
    try:
        url = f"https://api.exchangerate-api.com/v4/latest/{from_currency}"
        response = requests.get(url, timeout=10)
        data = response.json()
        return data['rates'].get(to_currency, 1.0)
    except:
        # Fallback to 1.0 if API fails
        return 1.0

# Routes
@api_router.post("/auth/register")
async def register(user_data: UserCreate):
    # Check if user exists
    existing_user = await db.users.find_one({'email': user_data.email})
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    # Create company for first user (admin)
    company_data = None
    if user_data.role == 'admin' or not await db.companies.find_one():
        # Get country/currency data
        countries_response = requests.get("https://restcountries.com/v3.1/all?fields=name,currencies")
        countries = countries_response.json()
        
        # Default to USD if API fails
        default_country = "United States"
        default_currency = "USD"
        
        company_data = Company(
            name=f"{user_data.name.split()[0]}'s Company",
            currency=default_currency,
            country=default_country
        )
        await db.companies.insert_one(company_data.model_dump())
        user_data.role = 'admin'
    else:
        # Get existing company
        company_data = await db.companies.find_one()
        if not company_data:
            raise HTTPException(status_code=400, detail="No company found")
        company_data = Company(**company_data)
    
    # Create user
    hashed_password = hash_password(user_data.password)
    user = User(
        email=user_data.email,
        name=user_data.name,
        role=user_data.role,
        company_id=company_data.id,
        manager_id=user_data.manager_id
    )
    
    # Store user with hashed password
    user_dict = user.model_dump()
    user_dict['password'] = hashed_password
    await db.users.insert_one(user_dict)
    
    # Create JWT token
    token = create_jwt_token(user.id, user.email)
    
    return {
        'token': token,
        'user': user.model_dump(),
        'company': company_data.model_dump()
    }

@api_router.post("/auth/login")
async def login(credentials: UserLogin):
    # Find user
    user_doc = await db.users.find_one({'email': credentials.email})
    if not user_doc:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    # Verify password
    if not verify_password(credentials.password, user_doc['password']):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    user = User(**user_doc)
    
    # Get company
    company = await db.companies.find_one({'id': user.company_id})
    
    # Create token
    token = create_jwt_token(user.id, user.email)
    
    return {
        'token': token,
        'user': user.model_dump(),
        'company': Company(**company).model_dump() if company else None
    }

@api_router.get("/auth/me")
async def get_me(current_user: User = Depends(get_current_user)):
    company = await db.companies.find_one({'id': current_user.company_id})
    return {
        'user': current_user.model_dump(),
        'company': Company(**company).model_dump() if company else None
    }

@api_router.get("/users")
async def get_users(current_user: User = Depends(get_current_user)):
    if current_user.role not in ['admin', 'manager']:
        raise HTTPException(status_code=403, detail="Permission denied")
    
    users = await db.users.find({'company_id': current_user.company_id}).to_list(length=None)
    return [User(**user).model_dump() for user in users]

@api_router.post("/users")
async def create_user(user_data: UserCreate, current_user: User = Depends(get_current_user)):
    if current_user.role != 'admin':
        raise HTTPException(status_code=403, detail="Permission denied")
    
    # Check if user exists
    existing_user = await db.users.find_one({'email': user_data.email})
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    # Create user
    hashed_password = hash_password(user_data.password)
    user = User(
        email=user_data.email,
        name=user_data.name,
        role=user_data.role,
        company_id=current_user.company_id,
        manager_id=user_data.manager_id
    )
    
    user_dict = user.model_dump()
    user_dict['password'] = hashed_password
    await db.users.insert_one(user_dict)
    
    return user.model_dump()

@api_router.post("/expenses")
async def create_expense(expense_data: ExpenseCreate, current_user: User = Depends(get_current_user)):
    # Get company currency for conversion
    company = await db.companies.find_one({'id': current_user.company_id})
    company_currency = company['currency']
    
    # Convert amount to company currency
    exchange_rate = await get_exchange_rate(expense_data.currency, company_currency)
    amount_in_company_currency = expense_data.amount * exchange_rate
    
    expense = Expense(
        employee_id=current_user.id,
        company_id=current_user.company_id,
        amount=expense_data.amount,
        currency=expense_data.currency,
        amount_in_company_currency=amount_in_company_currency,
        category=expense_data.category,
        description=expense_data.description,
        date=expense_data.date
    )
    
    await db.expenses.insert_one(expense.model_dump())
    return expense.model_dump()

@api_router.get("/expenses")
async def get_expenses(current_user: User = Depends(get_current_user)):
    query = {'company_id': current_user.company_id}
    
    # Filter based on role
    if current_user.role == 'employee':
        query['employee_id'] = current_user.id
    
    expenses = await db.expenses.find(query).sort('created_at', -1).to_list(length=None)
    
    # Add employee names
    for expense in expenses:
        employee = await db.users.find_one({'id': expense['employee_id']})
        expense['employee_name'] = employee['name'] if employee else 'Unknown'
    
    return [Expense(**expense).model_dump() for expense in expenses]

@api_router.put("/expenses/{expense_id}/approve")
async def approve_expense(expense_id: str, action: ApprovalAction, current_user: User = Depends(get_current_user)):
    if current_user.role not in ['admin', 'manager']:
        raise HTTPException(status_code=403, detail="Permission denied")
    
    expense = await db.expenses.find_one({'id': expense_id})
    if not expense:
        raise HTTPException(status_code=404, detail="Expense not found")
    
    # Add approval action
    approval_entry = {
        'approver_id': current_user.id,
        'approver_name': current_user.name,
        'action': action.action,
        'comment': action.comment,
        'timestamp': datetime.now(timezone.utc).isoformat()
    }
    
    update_data = {
        '$push': {'approval_flow': approval_entry},
        '$set': {
            'status': action.action + 'd',  # approved/rejected
            'updated_at': datetime.now(timezone.utc)
        }
    }
    
    await db.expenses.update_one({'id': expense_id}, update_data)
    return {'message': f'Expense {action.action}d successfully'}

@api_router.post("/expenses/ocr")
async def process_receipt_ocr(file: UploadFile = File(...), current_user: User = Depends(get_current_user)):
    if not file.content_type.startswith('image/'):
        raise HTTPException(status_code=400, detail="Only image files are allowed")
    
    try:
        # Read file content
        file_content = await file.read()
        
        # Save file temporarily
        temp_path = f"/tmp/{uuid.uuid4()}_{file.filename}"
        with open(temp_path, "wb") as f:
            f.write(file_content)
        
        # Use OpenAI Vision for OCR
        emergent_key = os.environ.get('EMERGENT_LLM_KEY')
        if not emergent_key:
            raise HTTPException(status_code=500, detail="OCR service not configured")
        
        chat = LlmChat(
            api_key=emergent_key,
            session_id=f"ocr_{uuid.uuid4()}",
            system_message="You are an expense receipt OCR assistant. Extract expense information from receipt images and return structured JSON data."
        ).with_model("gemini", "gemini-2.0-flash")
        
        image_file = FileContentWithMimeType(
            file_path=temp_path,
            mime_type=file.content_type
        )
        
        prompt = """Extract the following information from this receipt image and return ONLY a JSON object with these fields:
        {
            "amount": <number>,
            "currency": <3-letter currency code like USD, EUR>,
            "date": <ISO date format YYYY-MM-DD>,
            "description": <brief description of purchase>,
            "merchant": <store/restaurant name>,
            "category": <expense category like "Food", "Travel", "Office Supplies">
        }
        
        If any field cannot be determined, use null. Return only the JSON, no other text."""
        
        user_message = UserMessage(
            text=prompt,
            file_contents=[image_file]
        )
        
        response = await chat.send_message(user_message)
        
        # Clean up temp file
        os.unlink(temp_path)
        
        # Parse response
        try:
            # Remove any non-JSON text from response
            json_start = response.find('{')
            json_end = response.rfind('}') + 1
            if json_start >= 0 and json_end > json_start:
                json_str = response[json_start:json_end]
                ocr_data = json.loads(json_str)
            else:
                # Fallback parsing
                ocr_data = json.loads(response)
            
            return ocr_data
        except json.JSONDecodeError:
            # Return a default response if parsing fails
            return {
                "amount": None,
                "currency": "USD",
                "date": datetime.now().strftime("%Y-%m-%d"),
                "description": "Extracted from receipt",
                "merchant": None,
                "category": "Other"
            }
            
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"OCR processing failed: {str(e)}")

@api_router.get("/countries")
async def get_countries():
    """Get list of countries with currencies"""
    try:
        response = requests.get("https://restcountries.com/v3.1/all?fields=name,currencies", timeout=10)
        countries = response.json()
        
        country_list = []
        for country in countries:
            if 'currencies' in country and country['currencies']:
                currency_code = list(country['currencies'].keys())[0]
                currency_name = country['currencies'][currency_code].get('name', currency_code)
                country_list.append({
                    'name': country['name']['common'],
                    'currency_code': currency_code,
                    'currency_name': currency_name
                })
        
        return sorted(country_list, key=lambda x: x['name'])
    except:
        # Fallback data
        return [
            {'name': 'United States', 'currency_code': 'USD', 'currency_name': 'US Dollar'},
            {'name': 'United Kingdom', 'currency_code': 'GBP', 'currency_name': 'British Pound'},
            {'name': 'European Union', 'currency_code': 'EUR', 'currency_name': 'Euro'}
        ]

# Include router
app.include_router(api_router)

# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()