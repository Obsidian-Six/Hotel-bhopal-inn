# DEMO copy of the Daily Ops web app (PHP + SQLite). Sample data resets nightly.
FROM php:8.2-apache
COPY app/ /var/www/html/
COPY seed.php /seed.php
COPY entrypoint.sh /entrypoint.sh
RUN mkdir -p /var/dailyops-data && chown -R www-data /var/dailyops-data /var/www/html \
 && printf '<Directory /var/www/html>\n  AllowOverride None\n  Options -Indexes\n</Directory>\n' > /etc/apache2/conf-enabled/dailyops.conf \
 && chmod +x /entrypoint.sh
ENV TZ=Asia/Kolkata
CMD ["/entrypoint.sh"]
