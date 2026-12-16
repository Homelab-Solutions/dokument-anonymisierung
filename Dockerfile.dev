# DocShade – Laufzeit mit lokalen Werkzeugen zur Textgewinnung (keine Daten verlassen den Container dafür)
#   poppler-utils: pdftotext / pdftoppm (PDF-Textebene, Seiten als Bild für Scans)
#   tesseract-ocr + deu: Texterkennung für Scans und Bilder
# Der Quellcode wird per Bind-Mount eingebunden (siehe docker-compose.yml); Frontend-Build und npm install laufen beim Start.
FROM node:20-bookworm
RUN apt-get update \
 && apt-get install -y --no-install-recommends poppler-utils tesseract-ocr tesseract-ocr-deu \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
