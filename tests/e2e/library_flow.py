"""Parcours E2E : import de fichiers de prompts et bibliothèque Admin.
Usage : npm run build && python3 tests/e2e/library_flow.py
"""
import os, sys
from playwright.sync_api import sync_playwright, expect

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
URL = 'file://' + os.path.join(ROOT, 'dist', 'index.html')
FX = os.path.join(HERE, 'fixtures')
OUT = sys.argv[1] if len(sys.argv) > 1 else None
errors, steps = [], []
def ok(m): steps.append(m); print('✓', m)
def shot(pg, n):
    if OUT: pg.screenshot(path=os.path.join(OUT, n + '.png'))

with sync_playwright() as p:
  b = p.chromium.launch()
  try:
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2).new_page()
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(URL + '#prompt')
    expect(pg.locator('#tab-opt')).to_be_visible()

    # 1 prompt -> chargé dans l'optimiseur, pas de document
    pg.locator('#tab-opt .promptFile').set_input_files(os.path.join(FX, 'un-prompt.txt'))
    expect(pg.locator('#promptIn')).to_have_value('Tu es expert SEO. Rédige 5 titres pour la page d\'accueil d\'un plombier à Lyon, format liste, 60 caractères max.')
    expect(pg.locator('#scoreRing')).not_to_have_text('–')
    assert pg.evaluate("(JSON.parse(localStorage.getItem('aqm.v1') || '{}').library || []).length") == 0
    ok('Fichier à 1 prompt : chargé dans l\'optimiseur, aucun document créé')

    # Plusieurs prompts -> document sauvegardé (même non connecté)
    pg.locator('#tab-opt .promptFile').set_input_files(os.path.join(FX, 'mes-prompts.md'))
    expect(pg.locator('#impInfo')).to_contain_text('3 prompts détectés')
    lib = pg.evaluate("JSON.parse(localStorage.getItem('aqm.v1')).library")
    assert len(lib) == 1 and lib[0]['name'] == 'mes-prompts' and len(lib[0]['prompts']) == 3, lib
    assert [x['title'] for x in lib[0]['prompts']] == ['Relance client', 'Revue de code', 'Résumé']
    shot(pg, 'lib1_import')
    ok('Fichier à 3 prompts : document « mes-prompts » sauvegardé')

    # Ouvrir -> Admin exige la connexion
    pg.click('#openLib')
    expect(pg.locator('#scr-setup')).to_be_visible()
    expect(pg.locator('#libList')).to_be_hidden()
    ok('Bibliothèque protégée : connexion requise')
    pg.fill('#su-user', 'dimitri'); pg.fill('#su-pw', 'Quotas2026!ok'); pg.fill('#su-pw2', 'Quotas2026!ok')
    pg.click('#scr-setup button[type=submit]')
    expect(pg.locator('#scr-code')).to_be_visible(timeout=15000)
    pg.check('#codeAck'); pg.click('#codeDone')
    pg.click('.subnav [data-sub=lib]')
    expect(pg.locator('#sub-lib')).to_be_visible()
    expect(pg.locator('.doc')).to_have_count(1)
    pg.click('.doc summary')
    expect(pg.locator('.pitem')).to_have_count(3)
    expect(pg.locator('.pitem').nth(1)).to_contain_text('Revue de code')
    expect(pg.locator('.pitem .sc').first).to_contain_text('/100')
    shot(pg, 'lib2_admin')
    ok('Admin › Prompts : document, 3 prompts avec score')

    # Import depuis l'admin aussi
    pg.locator('#sub-lib .promptFile').set_input_files(os.path.join(FX, 'mes-prompts.md'))
    expect(pg.locator('.doc')).to_have_count(2)
    ok('Import possible depuis Admin › Prompts')

    # Utiliser -> optimiseur
    pg.locator('[data-use]').nth(1).click()
    expect(pg.locator('#tab-opt')).to_be_visible()
    expect(pg.locator('#promptIn')).to_have_value('Tu es développeur senior. Analyse ce code PHP et liste les failles de sécurité sous forme de tableau.')
    ok('« Utiliser » charge le prompt dans l\'optimiseur')

    # Suppression en deux clics
    pg.click('nav [data-tab=admin]')
    expect(pg.locator('#sub-lib')).to_be_visible()
    btn = pg.locator('[data-deldoc]').first
    btn.click(); expect(btn).to_have_text('Confirmer ?'); btn.click()
    expect(pg.locator('.doc')).to_have_count(1)
    ok('Suppression d\'un document (double confirmation)')

    # Persistance après rechargement + déconnexion
    pg.reload()
    assert pg.evaluate("JSON.parse(localStorage.getItem('aqm.v1')).library.length") == 1
    pg.click('#logoutBtn') if pg.locator('#logoutBtn').is_visible() else None
    ok('Bibliothèque conservée après rechargement')
  except Exception:
    pg.screenshot(path='/tmp/lib_fail.png'); raise
  finally:
    b.close()

if errors: print('ERREURS CONSOLE:', errors); sys.exit(1)
print(f'{len(steps)} étapes E2E réussies, 0 erreur console')
