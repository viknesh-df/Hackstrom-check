import requests

url = 'http://localhost:8000/api/v1/optimization/calculate'
payload = {
    'vessel_id': 1,
    'origin': 'Cape Town',
    'destination': 'New Mangalore',
    'optimization_strategy': 'smart'
}
r = requests.post(url, json=payload)
data = r.json()
wps = data.get('waypoints', [])
print(f"Waypoints returned: {len(wps)}")
for w in wps:
    print(w['lat'], w['lon'])
