# Navion Ultra – Premium Navigation PWA

Installierbare Navigations-PWA mit iOS-naher Oberfläche, OpenStreetMap-Karte, Routing, Wetter, Luftqualität, Ziel-POIs und Premium-Struktur.

## Start
```bash
cd navi-premium-pwa
python3 -m http.server 8080
```
Dann im Browser öffnen: `http://localhost:8080`. Auf dem iPhone: Teilen → Zum Home-Bildschirm.

## Enthalten
- iOS-inspirierte Glas-UI mit Bottom-Sheet und Tabs
- Tabs: Übersicht, Routen, Live, Orte, KI-Assistent, Setup
- Auto-, Fahrrad- und Fußgänger-Routing
- Alternative Routen, ETA, Distanz, Fahrzeit, Komfortscore
- Routen-Schritte / Manöverliste
- Standortbutton mit High-Accuracy-Geolocation
- Wetter am Ziel, Regen, Wind, UV und Luftqualität
- POIs am Ziel: Parken, Tankstellen, Ladesäulen, Apotheken, Restaurants
- Geschätzte Fahrtkosten und Eco-/Komfort-Hinweise
- PWA-Manifest, Service Worker, Homescreen-Icons
- Responsive Layout für iPhone und Desktop

## Datenquellen
- Karte: OpenStreetMap über Leaflet
- Routing: OSRM Demo-Server
- Geocoding: Nominatim / OpenStreetMap
- Wetter & Luftqualität: Open-Meteo
- Orte/POIs: Overpass API / OpenStreetMap

## Wichtige Produktions-Hinweise
Diese Version funktioniert als starke PWA-Demo. Für eine wirklich zuverlässige App mit vielen Nutzern brauchst du:
- eigenen Routing-Dienst oder OpenRouteService/GraphHopper/Mapbox/Google-Key
- eigene Map-Tiles oder kommerziellen Tile-Anbieter
- offiziellen Live-Verkehr-Anbieter
- Tankpreis-/Ladesäulen-/Parkhaus-APIs je Land
- Backend mit Cache, Rate-Limit, Datenschutz und Fehlerüberwachung
- native iOS-App für echtes CarPlay, Live Activities und iOS-Widgets

## Premium-Erweiterungen vorbereitet
- Live-Verkehr und Sperrungen
- Tempolimits und Fahrspurassistent
- Offline-Karten
- Sprachführung
- Fahrtenbuch
- Parken am Ziel
- Ladesäulenplanung für E-Autos
- KI-Routenbewertung

## Update: Navigation starten
- Neuer Button „Navigation starten“ nach erfolgreicher Routenberechnung.
- Live-Standortverfolgung per `navigator.geolocation.watchPosition`.
- Aktueller Schritt wird in der Übersicht angezeigt.
- Button „Beenden“ stoppt die Standortverfolgung sauber.
- Hinweis: Auf iPhone/Safari funktioniert Live-Standort nur über HTTPS oder lokal erlaubte Umgebung und mit Standortfreigabe.

## Update: automatische Zielankunft
- Die Navigation beendet sich jetzt automatisch, sobald der Nutzer innerhalb von ca. 35 Metern zum Ziel ist.
- Danach wird die Standortüberwachung gestoppt, der Navigationsmodus beendet und eine Ankunftsmeldung angezeigt.
- Der Radius ist in `app.js` über `arrivalRadiusM` anpassbar.
