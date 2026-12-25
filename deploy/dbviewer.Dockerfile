# Web viewer/editor for the SQLite database (https://github.com/coleifer/sqlite-web).
# Runs as the same user id as the app (1000 = "node") so file ownership in /data never changes.
FROM python:3.12-alpine
RUN pip install --no-cache-dir sqlite-web==0.7.1
USER 1000:1000
EXPOSE 8080
# Refuses to start without a password (DB_VIEWER_PASSWORD in the root .env).
# -P: password from SQLITE_WEB_PASSWORD · -r: read-only unless DB_EDIT=1 · -x: no browser
CMD ["sh", "-c", "[ ${#SQLITE_WEB_PASSWORD} -ge 12 ] || { echo 'Set DB_VIEWER_PASSWORD (12+ characters) in the root .env' >&2; exit 1; }; exec sqlite_web -H 0.0.0.0 -p 8080 -x -P $( [ \"$DB_EDIT\" = 1 ] || echo -r ) /data/app.db"]
