FROM node:22-alpine AS ui
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
FROM php:8.4-apache
RUN docker-php-ext-install pdo_mysql && printf '%s\n' '<Directory "/var/www/html/api">' '    CGIPassAuth On' '</Directory>' > /etc/apache2/conf-enabled/wayfare.conf && apache2ctl -t
COPY --from=ui /app/dist/ /var/www/html/
COPY api/ /var/www/html/api/
COPY bootstrap.php /opt/bootstrap.php
CMD ["sh","-c","php /opt/bootstrap.php && unset ADMIN_PASSWORD && export JWT_SECRET=$(php -r 'echo bin2hex(random_bytes(32));') && exec apache2-foreground"]
