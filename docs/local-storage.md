# Local storage
Files live under the app document directory in `local-data/` (one JSON file per collection plus `settings.json`).
Each file is a versioned envelope. Writes go temp file, then backup copy, then main file. On read the newest valid copy wins;
unreadable files are quarantined, not deleted. Restores validate format, version, ids and references, and save a safety copy first.
