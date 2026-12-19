FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 BIND_HOST=0.0.0.0 PORT=8621 SAIG_DATA=/data
WORKDIR /app
COPY settings.py base.py server.py membership.py launch.py index.html core.js membership.js location.js cashier.js app.js style.css ./
RUN mkdir /data && chown 10001:10001 /data
USER 10001:10001
VOLUME ["/data"]
EXPOSE 8621
HEALTHCHECK --interval=30s --timeout=4s --start-period=5s --retries=3 CMD ["python","-c","import os,json,urllib.request as u; assert json.load(u.urlopen('http://127.0.0.1:'+os.environ['PORT']+'/health',timeout=3))['ok']"]
CMD ["python","-B","server.py"]
