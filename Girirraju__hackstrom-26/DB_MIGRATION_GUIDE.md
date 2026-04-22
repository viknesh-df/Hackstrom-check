# Database Migration and Setup Guide

## 📊 Database Schema Updates

### Step 1: Add New Columns to Users Table

#### For SQLite (if using SQLite):

```sql
-- Add role column
ALTER TABLE users ADD COLUMN role VARCHAR DEFAULT 'captain';

-- Add fleet_id for fleet association
ALTER TABLE users ADD COLUMN fleet_id INTEGER;

-- Add vessel_id for vessel assignment (captains only)
ALTER TABLE users ADD COLUMN vessel_id INTEGER;

-- Add audit timestamp columns
ALTER TABLE users ADD COLUMN created_at DATETIME DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE users ADD COLUMN updated_at DATETIME DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE users ADD COLUMN last_login DATETIME;

-- Add metadata column for role-specific data
ALTER TABLE users ADD COLUMN metadata TEXT;

-- Add indexes for better query performance
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_fleet_id ON users(fleet_id);
CREATE INDEX idx_users_vessel_id ON users(vessel_id);
CREATE INDEX idx_users_created_at ON users(created_at);
```

#### For PostgreSQL:

```sql
-- Add role column
ALTER TABLE users ADD COLUMN role VARCHAR DEFAULT 'captain';

-- Add fleet_id for fleet association
ALTER TABLE users ADD COLUMN fleet_id INTEGER;

-- Add vessel_id for vessel assignment (captains only)
ALTER TABLE users ADD COLUMN vessel_id INTEGER;

-- Add audit timestamp columns
ALTER TABLE users ADD COLUMN created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE users ADD COLUMN updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE users ADD COLUMN last_login TIMESTAMP;

-- Add metadata column for role-specific data
ALTER TABLE users ADD COLUMN metadata TEXT;

-- Add indexes for better query performance
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_fleet_id ON users(fleet_id);
CREATE INDEX idx_users_vessel_id ON users(vessel_id);
CREATE INDEX idx_users_created_at ON users(created_at);
```

#### For MySQL:

```sql
-- Add role column
ALTER TABLE users ADD COLUMN role VARCHAR(50) DEFAULT 'captain' AFTER is_active;

-- Add fleet_id for fleet association
ALTER TABLE users ADD COLUMN fleet_id INT AFTER role;

-- Add vessel_id for vessel assignment (captains only)
ALTER TABLE users ADD COLUMN vessel_id INT AFTER fleet_id;

-- Add audit timestamp columns
ALTER TABLE users ADD COLUMN created_at DATETIME DEFAULT CURRENT_TIMESTAMP AFTER vessel_id;
ALTER TABLE users ADD COLUMN updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at;
ALTER TABLE users ADD COLUMN last_login DATETIME AFTER updated_at;

-- Add metadata column for role-specific data
ALTER TABLE users ADD COLUMN metadata LONGTEXT AFTER last_login;

-- Add indexes for better query performance
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_fleet_id ON users(fleet_id);
CREATE INDEX idx_users_vessel_id ON users(vessel_id);
CREATE INDEX idx_users_created_at ON users(created_at);
```

### Step 2: Migrate Existing Data

```sql
-- Update existing users to have a default role
UPDATE users SET role = 'captain' WHERE role IS NULL;

-- Set created_at for existing users (if not already set)
UPDATE users 
SET created_at = CURRENT_TIMESTAMP 
WHERE created_at IS NULL;

-- Update last_login for active users
-- UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE is_active = TRUE;
```

### Step 3: Create Foreign Key Constraints (Optional but Recommended)

If you have Fleet and Vessel tables:

```sql
-- For fleet association
ALTER TABLE users 
ADD CONSTRAINT fk_users_fleet_id 
FOREIGN KEY (fleet_id) REFERENCES fleets(id) ON DELETE SET NULL;

-- For vessel assignment
ALTER TABLE users 
ADD CONSTRAINT fk_users_vessel_id 
FOREIGN KEY (vessel_id) REFERENCES vessels(id) ON DELETE SET NULL;
```

## 🔄 SQLAlchemy Migration (Using Alembic)

If you use Alembic for migrations, create a new migration file:

```python
# alembic/versions/001_add_rbac_columns.py

from alembic import op
import sqlalchemy as sa

def upgrade():
    op.add_column('users', sa.Column('role', sa.String(50), server_default='captain'))
    op.add_column('users', sa.Column('fleet_id', sa.Integer(), nullable=True))
    op.add_column('users', sa.Column('vessel_id', sa.Integer(), nullable=True))
    op.add_column('users', sa.Column('created_at', sa.DateTime(), server_default=sa.func.now()))
    op.add_column('users', sa.Column('updated_at', sa.DateTime(), server_default=sa.func.now()))
    op.add_column('users', sa.Column('last_login', sa.DateTime(), nullable=True))
    op.add_column('users', sa.Column('metadata', sa.String(), nullable=True))
    
    # Add indexes
    op.create_index('idx_users_role', 'users', ['role'])
    op.create_index('idx_users_fleet_id', 'users', ['fleet_id'])
    op.create_index('idx_users_vessel_id', 'users', ['vessel_id'])
    op.create_index('idx_users_created_at', 'users', ['created_at'])

def downgrade():
    op.drop_index('idx_users_created_at', 'users')
    op.drop_index('idx_users_vessel_id', 'users')
    op.drop_index('idx_users_fleet_id', 'users')
    op.drop_index('idx_users_role', 'users')
    
    op.drop_column('users', 'metadata')
    op.drop_column('users', 'last_login')
    op.drop_column('users', 'updated_at')
    op.drop_column('users', 'created_at')
    op.drop_column('users', 'vessel_id')
    op.drop_column('users', 'fleet_id')
    op.drop_column('users', 'role')
```

Then run:
```bash
alembic upgrade head
```

## 📋 Pre-Deployment Checklist

### Code Implementation
- [x] RBAC core module created (`app/core/rbac.py`)
- [x] Authorization module created (`app/core/authorization.py`)
- [x] RBAC router created (`app/routers/rbac.py`)
- [x] User model updated
- [x] User schemas updated
- [x] Security module updated
- [x] Auth router updated
- [x] Main app updated with RBAC router

### Database
- [ ] Database migration scripts reviewed
- [ ] Database backup created
- [ ] Migration applied to development database
- [ ] Migration tested with rollback procedure
- [ ] Production database backed up
- [ ] Migration applied to staging database
- [ ] Migration applied to production database

### Application
- [ ] Backend application tested with new database schema
- [ ] All existing endpoints still working
- [ ] New RBAC endpoints tested
- [ ] User creation with roles tested
- [ ] Role-based access control verified
- [ ] Permission checks working correctly

### Testing
- [ ] Unit tests for RBAC system created
- [ ] Integration tests for protected endpoints
- [ ] Test suite for all three roles
- [ ] Permission denial scenarios tested
- [ ] Scope-based access tested (fleet/vessel level)

### Frontend
- [ ] Frontend updated to call `/api/v1/rbac/me` endpoint
- [ ] Permission checks implemented in UI
- [ ] Admin UI created for user management
- [ ] Role-based UI rendering implemented
- [ ] Frontend tested with different roles

### Documentation
- [ ] Implementation guide completed
- [ ] Quick reference created
- [ ] Router examples documented
- [ ] API documentation updated
- [ ] Team trained on RBAC system

### Deployment
- [ ] Release notes prepared
- [ ] Deployment plan reviewed
- [ ] Rollback plan tested
- [ ] Monitoring alerts configured
- [ ] User communication prepared

## 🧪 Testing the Migration

### 1. Test New User Creation with Roles

```bash
# Create an admin user
curl -X POST http://localhost:8000/api/v1/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@example.com",
    "full_name": "System Admin",
    "password": "secure_password",
    "role": "admin"
  }'

# Create a fleet manager
curl -X POST http://localhost:8000/api/v1/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "email": "manager@example.com",
    "full_name": "Fleet Manager",
    "password": "secure_password",
    "role": "fleet_manager"
  }'

# Create a captain
curl -X POST http://localhost:8000/api/v1/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "email": "captain@example.com",
    "full_name": "Ship Captain",
    "password": "secure_password",
    "role": "captain"
  }'
```

### 2. Test Role Retrieval

```bash
# Get all roles
curl http://localhost:8000/api/v1/rbac/roles

# Get specific role
curl http://localhost:8000/api/v1/rbac/roles/admin

# Get all permissions
curl http://localhost:8000/api/v1/rbac/permissions
```

### 3. Test Role-Based Access

```bash
# Login as admin
ADMIN_TOKEN=$(curl -X POST http://localhost:8000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username": "admin@example.com", "password": "secure_password"}' \
  | jq -r '.access_token')

# Get admin's permissions
curl -H "Authorization: Bearer $ADMIN_TOKEN" \
  http://localhost:8000/api/v1/rbac/me

# Try accessing admin-only endpoint with captain token
CAPTAIN_TOKEN=$(curl -X POST http://localhost:8000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username": "captain@example.com", "password": "secure_password"}' \
  | jq -r '.access_token')

# This should return 403 Forbidden
curl -H "Authorization: Bearer $CAPTAIN_TOKEN" \
  http://localhost:8000/api/v1/rbac/users/1 \
  -X GET
```

### 4. Verify Database Schema

```sql
-- Check users table structure
PRAGMA table_info(users);  -- SQLite
DESCRIBE users;             -- MySQL
\d users;                   -- PostgreSQL

-- Check that new columns exist
SELECT role, fleet_id, vessel_id, created_at FROM users LIMIT 5;
```

## 🔧 Troubleshooting Migration

### Issue: "table users has no column named role"
**Solution**: Migration hasn't been applied yet. Run the SQL commands above.

### Issue: "Duplicate column name"
**Solution**: Column already exists. Check current schema or skip that part of migration.

### Issue: "Foreign key constraint fails"
**Solution**: Parent records don't exist. Create Fleet/Vessel records first or adjust migration.

### Issue: Rollback needed
**Solution**: Run these commands to remove RBAC columns:

```sql
-- SQLite
ALTER TABLE users DROP COLUMN role;
ALTER TABLE users DROP COLUMN fleet_id;
ALTER TABLE users DROP COLUMN vessel_id;
ALTER TABLE users DROP COLUMN created_at;
ALTER TABLE users DROP COLUMN updated_at;
ALTER TABLE users DROP COLUMN last_login;
ALTER TABLE users DROP COLUMN metadata;

-- PostgreSQL
ALTER TABLE users DROP COLUMN role;
ALTER TABLE users DROP COLUMN fleet_id;
ALTER TABLE users DROP COLUMN vessel_id;
ALTER TABLE users DROP COLUMN created_at;
ALTER TABLE users DROP COLUMN updated_at;
ALTER TABLE users DROP COLUMN last_login;
ALTER TABLE users DROP COLUMN metadata;

-- MySQL
ALTER TABLE users DROP COLUMN role;
ALTER TABLE users DROP COLUMN fleet_id;
ALTER TABLE users DROP COLUMN vessel_id;
ALTER TABLE users DROP COLUMN created_at;
ALTER TABLE users DROP COLUMN updated_at;
ALTER TABLE users DROP COLUMN last_login;
ALTER TABLE users DROP COLUMN metadata;
```

## 📈 Post-Migration Verification

### 1. Data Integrity Check

```sql
-- Check all users have a role
SELECT COUNT(*) as count_without_role FROM users WHERE role IS NULL;
-- Should return 0

-- Check created_at is populated
SELECT COUNT(*) as count_without_timestamp FROM users WHERE created_at IS NULL;
-- Should return 0

-- Verify role values are valid
SELECT DISTINCT role FROM users;
-- Should return: 'admin', 'fleet_manager', 'captain'
```

### 2. Performance Check

```sql
-- Verify indexes created successfully
-- SQLite
PRAGMA index_list(users);

-- MySQL
SELECT * FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_NAME = 'users';

-- PostgreSQL
SELECT indexname FROM pg_indexes WHERE tablename = 'users';
```

### 3. Application Health Check

```bash
# Test endpoint response times
time curl http://localhost:8000/api/v1/rbac/roles

# Check database connection
curl http://localhost:8000/api/v1/rbac/me -H "Authorization: Bearer $TOKEN"
```

## 📚 Migration Documentation

Save this file and the migration scripts in your project:
- `/docs/RBAC_DB_MIGRATION.md` - This file
- `/docs/migration_scripts/` - SQL scripts directory
- `/alembic/versions/` - Alembic migration files (if using)

## ✅ Final Sign-Off

After completing all steps above:

- [ ] Database migration completed successfully
- [ ] All data migrated correctly
- [ ] Application running with new schema
- [ ] RBAC functionality verified
- [ ] No errors in application logs
- [ ] Backups verified and secure
- [ ] Team notified of changes
- [ ] Documentation updated
- [ ] Ready for production

---

**Migration Status**: Ready for implementation
