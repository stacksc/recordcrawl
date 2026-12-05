"""Shared constants: categories, states and the shows table schema (used by the API and data/build_db.py)."""
CATEGORIES = {
    "vinyl": "Vinyl records", "cds": "CDs & tapes", "audio": "Audio gear", "memorabilia": "Music memorabilia", "multi": "Multi-category",
}
EVENT_TYPES = {"show": "Show", "auction": "Auction"}
STATUSES = ("scheduled", "cancelled", "postponed")
MAX_FROM_ZIP_MI = 60  # coordinates farther than this from their own ZIP are treated as mis-geocoded

STATES = {
    "AL": "Alabama", "AK": "Alaska", "AZ": "Arizona", "AR": "Arkansas", "CA": "California", "CO": "Colorado",
    "CT": "Connecticut", "DE": "Delaware", "DC": "District of Columbia", "FL": "Florida", "GA": "Georgia",
    "HI": "Hawaii", "ID": "Idaho", "IL": "Illinois", "IN": "Indiana", "IA": "Iowa", "KS": "Kansas",
    "KY": "Kentucky", "LA": "Louisiana", "ME": "Maine", "MD": "Maryland", "MA": "Massachusetts",
    "MI": "Michigan", "MN": "Minnesota", "MS": "Mississippi", "MO": "Missouri", "MT": "Montana",
    "NE": "Nebraska", "NV": "Nevada", "NH": "New Hampshire", "NJ": "New Jersey", "NM": "New Mexico",
    "NY": "New York", "NC": "North Carolina", "ND": "North Dakota", "OH": "Ohio", "OK": "Oklahoma",
    "OR": "Oregon", "PA": "Pennsylvania", "RI": "Rhode Island", "SC": "South Carolina", "SD": "South Dakota",
    "TN": "Tennessee", "TX": "Texas", "UT": "Utah", "VT": "Vermont", "VA": "Virginia", "WA": "Washington",
    "WV": "West Virginia", "WI": "Wisconsin", "WY": "Wyoming", "PR": "Puerto Rico",
}
STATE_BY_NAME = {v.lower(): k for k, v in STATES.items()}

# Schema of the read-only shows DB. `categories` is ",a,b," so LIKE '%,a,%' matches.
SHOWS_COLUMNS = """
  id TEXT PRIMARY KEY, name TEXT NOT NULL, event_type TEXT NOT NULL DEFAULT 'show', description TEXT,
  start_date TEXT NOT NULL, end_date TEXT NOT NULL, event_status TEXT NOT NULL DEFAULT 'scheduled',
  venue TEXT, address TEXT, city TEXT NOT NULL, state_abbrev TEXT NOT NULL, zip TEXT NOT NULL,
  lat REAL NOT NULL, lon REAL NOT NULL, geo_source TEXT NOT NULL, geo_fixed INTEGER NOT NULL DEFAULT 0,
  admission TEXT, table_count INTEGER, categories TEXT NOT NULL,
  organizer TEXT, url TEXT, series_id TEXT, source TEXT, source_url TEXT, last_verified TEXT
"""
