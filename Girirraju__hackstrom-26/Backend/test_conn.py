import psycopg2

uris = [
    'postgresql://postgres.pvlybsegrsxzggzsxghr:giriraju%401234@aws-1-ap-southeast-2.pooler.supabase.com:5432/postgres?sslmode=require',
    'postgresql://postgres.pvlybsegrsxzggzsxghr:giriraju%401234@aws-1-ap-southeast-2.pooler.supabase.com:6543/postgres?sslmode=require',
]

for uri in uris:
    try:
        print(f"Trying {(uri.split('@'))[1]} ...")
        conn = psycopg2.connect(uri, connect_timeout=5)
        print('SUCCESS!')
        conn.close()
    except Exception as e:
        print('FAILED:', str(e).strip().split('\n')[0])
