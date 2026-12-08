#!/bin/sh
# Cambia la versión en las URLs de los archivos para que el navegador no mezcle versiones viejas.
# Uso: ./bump.sh  (antes de cada commit que cambie JS o CSS)
V=$(date +%Y%m%d%H%M)
sed -i '' -E "s/\?v=[0-9a-z]+/?v=$V/g" index.html app.js engine.js
echo "versión $V"
