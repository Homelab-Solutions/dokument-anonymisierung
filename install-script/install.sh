#!/bin/bash

set -e

echo "🎭 DocShade - Installationsskript für Linux"
echo "==========================================="
echo ""

# Farben für Ausgabe
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Prüfen ob Docker installiert ist
if ! command -v docker &> /dev/null; then
    echo -e "${RED}✗ Docker ist nicht installiert${NC}"
    echo "Installieren Sie Docker von: https://docs.docker.com/install/"
    exit 1
fi

echo -e "${GREEN}✓ Docker gefunden${NC}"

# Prüfen ob Docker Compose installiert ist
if ! command -v docker-compose &> /dev/null; then
    echo -e "${RED}✗ Docker Compose ist nicht installiert${NC}"
    echo "Installieren Sie Docker Compose von: https://docs.docker.com/compose/install/"
    exit 1
fi

echo -e "${GREEN}✓ Docker Compose gefunden${NC}"
echo ""

# Zielverzeichnis
read -p "Zielverzeichnis für Installation (Standard: /opt/docshade): " INSTALL_DIR
INSTALL_DIR=${INSTALL_DIR:-/opt/docshade}

# Verzeichnis erstellen
if [ -d "$INSTALL_DIR" ]; then
    echo -e "${YELLOW}⚠ Verzeichnis existiert bereits${NC}"
    read -p "Fortfahren und existierende Dateien überschreiben? (j/n): " CONTINUE
    if [ "$CONTINUE" != "j" ]; then
        exit 0
    fi
else
    mkdir -p "$INSTALL_DIR"
    echo -e "${GREEN}✓ Verzeichnis erstellt: $INSTALL_DIR${NC}"
fi

cd "$INSTALL_DIR"

# Prüfen ob git installiert ist
if command -v git &> /dev/null; then
    read -p "Git-Repository klonen? (j/n): " CLONE_GIT
    if [ "$CLONE_GIT" = "j" ]; then
        read -p "Repository-URL (oder leer für Demo-Setup): " GIT_URL
        if [ -n "$GIT_URL" ]; then
            git clone "$GIT_URL" .
            echo -e "${GREEN}✓ Repository geklont${NC}"
        fi
    fi
fi

# Falls noch keine Dateien vorhanden, erstelle minimale Struktur
if [ ! -f "$INSTALL_DIR/docker-compose.yml" ]; then
    echo -e "${YELLOW}Erstelle Projektstruktur...${NC}"
    mkdir -p backend frontend db-scripts
    echo "✓ Verzeichnisse erstellt"
fi

echo ""
echo -e "${YELLOW}Konfiguration:${NC}"
echo ""

# JWT Secret generieren
JWT_SECRET="${JWT_SECRET:-$(openssl rand -base64 32)}"
echo "JWT-Secret erzeugt (steht nur in backend/.env)"

# .env erstellen/aktualisieren
: "${DB_PASSWORD:?Bitte DB_PASSWORD als Umgebungsvariable setzen (z. B. DB_PASSWORD=... ./install.sh)}"
if [ ! -f "$INSTALL_DIR/backend/.env" ]; then
    cat > "$INSTALL_DIR/backend/.env" << EOF
NODE_ENV=production
PORT=3004
DB_HOST=dokument_anonymisierung_db
DB_PORT=3306
DB_USER=appfactory_admin
DB_PASSWORD=${DB_PASSWORD}
DB_NAME=dokument_anonymisierung_db
JWT_SECRET=${JWT_SECRET}
FRONTEND_URL=http://localhost:3000
LOG_LEVEL=info
EOF
    echo -e "${GREEN}✓ Backend .env erstellt${NC}"
fi

if [ ! -f "$INSTALL_DIR/frontend/.env" ]; then
    cat > "$INSTALL_DIR/frontend/.env" << EOF
VITE_API_URL=http://localhost:3004
VITE_APP_NAME=DocShade
VITE_APP_VERSION=1.0.0
EOF
    echo -e "${GREEN}✓ Frontend .env erstellt${NC}"
fi

echo ""
echo -e "${YELLOW}Container starten...${NC}"

# Docker Compose starten
docker-compose -f "$INSTALL_DIR/docker-compose.yml" up -d

# Warten bis die Services laufen
echo "Warte bis Services starten..."
sleep 10

# Datenbank initialisieren
echo "Initialisiere Datenbank..."
docker-compose -f "$INSTALL_DIR/docker-compose.yml" exec -T mariadb mysql -u appfactory_admin -p"$DB_PASSWORD" dokument_anonymisierung_db < "$INSTALL_DIR/db-scripts/init.sql" 2>/dev/null || echo "Datenbank bereits initialisiert"

echo ""
echo -e "${GREEN}✓ Installation abgeschlossen!${NC}"
echo ""
echo "Zugriff:"
echo "  🌐 Frontend:   http://localhost:3000"
echo "  🔧 Backend:    http://localhost:3004"
echo "  💾 Datenbank:  localhost:3306"
echo ""
echo "Nächste Schritte:"
echo "  1. Frontend öffnen: http://localhost:3000"
echo "  2. Benutzer registrieren"
echo "  3. AI-API-Key in Einstellungen eingeben"
echo "  4. Erste Dokumentverarbeitung testen"
echo ""
echo "Logs anschauen:"
echo "  docker-compose -f $INSTALL_DIR/docker-compose.yml logs -f"
echo ""
echo "Container stoppen:"
echo "  docker-compose -f $INSTALL_DIR/docker-compose.yml down"
echo ""
