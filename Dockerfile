# Serves the static site with nginx. Only the files the site needs go into the image.
FROM nginx:alpine
COPY index.html styles.css game.js map.js links.js /usr/share/nginx/html/
COPY assets /usr/share/nginx/html/assets
