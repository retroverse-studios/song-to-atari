#   make           the page: site/index.html
#   make test      checks the parts, checks them against Two Voices' own compiler and cartridge
#                  (needs ../two-voices), then tries the page in Chrome with no window
#   make share     site/share.png, the picture that goes with a shared link
#   make serve     look at the page at http://localhost:8604
#   make pages     the spec, journal and AI statement as pages of the site
#                  (needs ../landing-kit and pandoc)
#
# You need Node and, for `npm ci`, the internet once.

all: site/index.html

node_modules: package.json package-lock.json
	npm ci
	touch node_modules

site/index.html: node_modules page/page.html page/pole-ten.mp3 THIRD-PARTY.txt $(wildcard src/*.js src/*.mjs src/core/*.js)
	mkdir -p site
	node src/build.mjs

pages:
	node ../landing-kit/pages.mjs

share: all
	node tools/share.mjs

test: all
	sh tools/test.sh

serve: all
	python3 -m http.server 8604 -d site

.PHONY: all pages share test serve
