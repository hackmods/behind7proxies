# Serves the static site with nginx. Only the files the site needs go into the image.
FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html styles.css game.js map.js links.js /usr/share/nginx/html/
COPY assets /usr/share/nginx/html/assets
