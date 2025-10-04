import requests
import sys
import json
from datetime import datetime, timezone
import uuid
import time

class ExpenseTrackerAPITester:
    def __init__(self, base_url="https://receipt-tracker-44.preview.emergentagent.com"):
        self.base_url = base_url
        self.api_url = f"{base_url}/api"
        self.token = None
        self.user_data = None
        self.company_data = None
        self.tests_run = 0
        self.tests_passed = 0
        self.test_results = []

    def log_test(self, name, success, details=""):
        """Log test result"""
        self.tests_run += 1
        if success:
            self.tests_passed += 1
            print(f"✅ {name} - PASSED")
        else:
            print(f"❌ {name} - FAILED: {details}")
        
        self.test_results.append({
            "test": name,
            "status": "PASSED" if success else "FAILED",
            "details": details
        })

    def run_test(self, name, method, endpoint, expected_status, data=None, files=None):
        """Run a single API test"""
        url = f"{self.api_url}/{endpoint}"
        headers = {'Content-Type': 'application/json'}
        if self.token:
            headers['Authorization'] = f'Bearer {self.token}'

        print(f"\n🔍 Testing {name}...")
        print(f"   URL: {url}")
        
        try:
            if files:
                # Remove Content-Type for file uploads
                headers.pop('Content-Type', None)
                
            if method == 'GET':
                response = requests.get(url, headers=headers, timeout=30)
            elif method == 'POST':
                if files:
                    response = requests.post(url, headers=headers, files=files, timeout=30)
                else:
                    response = requests.post(url, json=data, headers=headers, timeout=30)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=headers, timeout=30)

            print(f"   Status: {response.status_code}")
            
            success = response.status_code == expected_status
            response_data = {}
            
            try:
                response_data = response.json()
                if not success:
                    print(f"   Response: {response_data}")
            except:
                if not success:
                    print(f"   Response: {response.text[:200]}")

            self.log_test(name, success, f"Expected {expected_status}, got {response.status_code}")
            return success, response_data

        except Exception as e:
            error_msg = f"Network error: {str(e)}"
            print(f"   Error: {error_msg}")
            self.log_test(name, False, error_msg)
            return False, {}

    def test_user_registration(self):
        """Test user registration"""
        timestamp = datetime.now().strftime('%H%M%S')
        test_user = {
            "name": f"Test Admin {timestamp}",
            "email": f"admin{timestamp}@test.com",
            "password": "TestPass123!",
            "role": "admin"
        }
        
        success, response = self.run_test(
            "User Registration",
            "POST",
            "auth/register",
            200,
            data=test_user
        )
        
        if success and 'token' in response:
            self.token = response['token']
            self.user_data = response.get('user')
            self.company_data = response.get('company')
            print(f"   Registered user: {self.user_data.get('name')} ({self.user_data.get('role')})")
            return True
        return False

    def test_user_login(self):
        """Test user login with registered credentials"""
        if not self.user_data:
            self.log_test("User Login", False, "No user data available")
            return False
            
        login_data = {
            "email": self.user_data['email'],
            "password": "TestPass123!"
        }
        
        success, response = self.run_test(
            "User Login",
            "POST",
            "auth/login",
            200,
            data=login_data
        )
        
        if success and 'token' in response:
            self.token = response['token']
            return True
        return False

    def test_auth_me(self):
        """Test getting current user info"""
        success, response = self.run_test(
            "Get Current User",
            "GET",
            "auth/me",
            200
        )
        return success

    def test_create_expense(self):
        """Test creating an expense"""
        expense_data = {
            "amount": 25.50,
            "currency": "USD",
            "category": "Food & Dining",
            "description": "Team lunch at restaurant",
            "date": datetime.now(timezone.utc).isoformat()
        }
        
        success, response = self.run_test(
            "Create Expense",
            "POST",
            "expenses",
            200,
            data=expense_data
        )
        
        if success and 'id' in response:
            self.expense_id = response['id']
            print(f"   Created expense ID: {self.expense_id}")
            return True
        return False

    def test_get_expenses(self):
        """Test getting expenses list"""
        success, response = self.run_test(
            "Get Expenses",
            "GET",
            "expenses",
            200
        )
        
        if success and isinstance(response, list):
            print(f"   Found {len(response)} expenses")
            return True
        return False

    def test_create_user(self):
        """Test creating a new user (admin only)"""
        timestamp = datetime.now().strftime('%H%M%S')
        user_data = {
            "name": f"Test Employee {timestamp}",
            "email": f"employee{timestamp}@test.com",
            "password": "TestPass123!",
            "role": "employee"
        }
        
        success, response = self.run_test(
            "Create User",
            "POST",
            "users",
            200,
            data=user_data
        )
        
        if success and 'id' in response:
            self.employee_id = response['id']
            print(f"   Created user ID: {self.employee_id}")
            return True
        return False

    def test_get_users(self):
        """Test getting users list"""
        success, response = self.run_test(
            "Get Users",
            "GET",
            "users",
            200
        )
        
        if success and isinstance(response, list):
            print(f"   Found {len(response)} users")
            return True
        return False

    def test_expense_approval(self):
        """Test expense approval workflow"""
        if not hasattr(self, 'expense_id'):
            self.log_test("Expense Approval", False, "No expense ID available")
            return False
            
        approval_data = {
            "action": "approve",
            "comment": "Approved for team building"
        }
        
        success, response = self.run_test(
            "Approve Expense",
            "PUT",
            f"expenses/{self.expense_id}/approve",
            200,
            data=approval_data
        )
        return success

    def test_get_countries(self):
        """Test getting countries list"""
        success, response = self.run_test(
            "Get Countries",
            "GET",
            "countries",
            200
        )
        
        if success and isinstance(response, list) and len(response) > 0:
            print(f"   Found {len(response)} countries")
            return True
        return False

    def test_ocr_functionality(self):
        """Test OCR functionality with a dummy image"""
        # Create a simple test image (1x1 pixel PNG)
        import base64
        
        # Minimal PNG data (1x1 transparent pixel)
        png_data = base64.b64decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChAI9jU77yQAAAABJRU5ErkJggg=='
        )
        
        files = {
            'file': ('test_receipt.png', png_data, 'image/png')
        }
        
        success, response = self.run_test(
            "OCR Receipt Processing",
            "POST",
            "expenses/ocr",
            200,
            files=files
        )
        
        if success:
            print(f"   OCR Response: {response}")
            return True
        return False

    def test_invalid_endpoints(self):
        """Test invalid endpoints return proper errors"""
        success, response = self.run_test(
            "Invalid Endpoint",
            "GET",
            "invalid/endpoint",
            404
        )
        return success

    def test_unauthorized_access(self):
        """Test unauthorized access"""
        # Temporarily remove token
        temp_token = self.token
        self.token = None
        
        success, response = self.run_test(
            "Unauthorized Access",
            "GET",
            "expenses",
            401
        )
        
        # Restore token
        self.token = temp_token
        return success

    def run_all_tests(self):
        """Run all tests in sequence"""
        print("🚀 Starting Expense Tracker API Tests")
        print(f"📍 Testing endpoint: {self.api_url}")
        print("=" * 60)

        # Authentication Tests
        print("\n📋 AUTHENTICATION TESTS")
        if not self.test_user_registration():
            print("❌ Registration failed - stopping tests")
            return False
            
        self.test_user_login()
        self.test_auth_me()
        
        # Core Functionality Tests
        print("\n📋 EXPENSE MANAGEMENT TESTS")
        self.test_create_expense()
        self.test_get_expenses()
        
        # User Management Tests
        print("\n📋 USER MANAGEMENT TESTS")
        self.test_create_user()
        self.test_get_users()
        
        # Approval Workflow Tests
        print("\n📋 APPROVAL WORKFLOW TESTS")
        self.test_expense_approval()
        
        # Additional Features
        print("\n📋 ADDITIONAL FEATURES TESTS")
        self.test_get_countries()
        self.test_ocr_functionality()
        
        # Security Tests
        print("\n📋 SECURITY TESTS")
        self.test_unauthorized_access()
        self.test_invalid_endpoints()

        return True

    def print_summary(self):
        """Print test summary"""
        print("\n" + "=" * 60)
        print("📊 TEST SUMMARY")
        print("=" * 60)
        print(f"Total Tests: {self.tests_run}")
        print(f"Passed: {self.tests_passed}")
        print(f"Failed: {self.tests_run - self.tests_passed}")
        print(f"Success Rate: {(self.tests_passed/self.tests_run*100):.1f}%")
        
        if self.tests_run - self.tests_passed > 0:
            print("\n❌ FAILED TESTS:")
            for result in self.test_results:
                if result['status'] == 'FAILED':
                    print(f"   • {result['test']}: {result['details']}")
        
        return self.tests_passed == self.tests_run

def main():
    tester = ExpenseTrackerAPITester()
    
    try:
        success = tester.run_all_tests()
        all_passed = tester.print_summary()
        
        # Save results to file
        with open('/app/backend_test_results.json', 'w') as f:
            json.dump({
                'timestamp': datetime.now().isoformat(),
                'total_tests': tester.tests_run,
                'passed_tests': tester.tests_passed,
                'success_rate': tester.tests_passed/tester.tests_run*100 if tester.tests_run > 0 else 0,
                'results': tester.test_results
            }, f, indent=2)
        
        return 0 if all_passed else 1
        
    except Exception as e:
        print(f"\n💥 Test execution failed: {str(e)}")
        return 1

if __name__ == "__main__":
    sys.exit(main())