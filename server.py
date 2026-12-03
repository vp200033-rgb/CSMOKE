import http.server
import socketserver
import webbrowser
import os

PORT = 8000

class NoCacheHTTPRequestHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()

if __name__ == '__main__':
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    print("=" * 60)
    print("  CS2 TACTICAL LINEUPS - SERWER LOKALNY Z WYŁĄCZONYM CACHE")
    print("=" * 60)
    print(f"Adres strony: http://localhost:{PORT}")
    print("Wszystkie pliki (.js, .css, obrazy .png) są serwowane na żywo bez buforowania.")
    print("=" * 60)
    try:
        webbrowser.open(f'http://localhost:{PORT}')
    except Exception:
        pass
    # Używamy ThreadingTCPServer dla wielowątkowej, równoległej obsługi zapytań (obrazy, skrypty)
    socketserver.ThreadingTCPServer.allow_reuse_address = True
    with socketserver.ThreadingTCPServer(('', PORT), NoCacheHTTPRequestHandler) as httpd:
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nZatrzymano serwer.")
