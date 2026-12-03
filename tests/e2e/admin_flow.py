"""Parcours E2E de l'espace Admin (Playwright/Chromium).
Usage : npm run build && python3 tests/e2e/admin_flow.py [chemin_captures]
"""
import sys, os, re
from playwright.sync_api import sync_playwright, expect

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
URL = 'file://' + os.path.join(ROOT, 'dist', 'index.html')
OUT = sys.argv[1] if len(sys.argv) > 1 else None
PW, PW2 = 'Quotas2026!ok', 'Nouveau2026pass'
errors, steps = [], []

def ok(msg): steps.append(msg); print('✓', msg)
def shot(pg, name):
    if OUT: pg.screenshot(path=os.path.join(OUT, name + '.png'), full_page=False)

with sync_playwright() as p:
  b = p.chromium.launch()
  try:
      ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
      ctx.grant_permissions(['clipboard-read', 'clipboard-write'])
      pg = ctx.new_page()
      pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
      pg.on('pageerror', lambda e: errors.append(str(e)))
      pg.goto(URL)

      # Comptes / Données ne sont plus dans la barre principale
      tabs = pg.locator('nav button').all_inner_texts()
      assert not any('Comptes' in t or 'Données' in t for t in tabs), tabs
      assert any('Admin' in t for t in tabs)
      ok('Navigation : Quotas, Prompt, Admin (Comptes/Données retirés)')

      pg.click('nav [data-tab=admin]')
      expect(pg.locator('#scr-setup')).to_be_visible()
      expect(pg.locator('#panel')).to_be_hidden()
      ok('Premier accès : écran de création, panneau masqué')
      pg.fill('#su-user', 'Dimitri')
      pg.fill('#su-pw', 'court')
      pg.fill('#su-pw2', 'court')
      pg.click('#scr-setup button[type=submit]')
      expect(pg.locator('#su-err')).to_contain_text('10 caractères')
      ok('Mot de passe faible refusé')

      pg.fill('#su-pw', PW)
      # Œil : bascule password <-> text
      assert pg.get_attribute('#su-pw', 'type') == 'password'
      pg.click('[data-eye=su-pw]')
      assert pg.get_attribute('#su-pw', 'type') == 'text'
      assert pg.get_attribute('[data-eye=su-pw]', 'aria-pressed') == 'true'
      shot(pg, '1_setup_oeil')
      pg.click('[data-eye=su-pw]')
      assert pg.get_attribute('#su-pw', 'type') == 'password'
      ok('Œil : afficher / masquer + aria-pressed')
      pg.fill('#su-pw2', 'Different2026x')
      pg.click('#scr-setup button[type=submit]')
      expect(pg.locator('#su-err')).to_contain_text('ne correspondent pas')
      pg.fill('#su-pw2', PW)
      pg.click('#scr-setup button[type=submit]')
      expect(pg.locator('#scr-code')).to_be_visible(timeout=15000)
      code = pg.inner_text('#codeOut').strip()
      assert re.fullmatch(r'[A-Z2-9]{4}(-[A-Z2-9]{4}){3}', code), code
      assert pg.is_disabled('#codeDone')
      shot(pg, '2_code')
      stored = pg.evaluate("localStorage.getItem('aqm.admin')")
      assert PW not in stored and code.replace('-', '') not in stored
      ok('Accès créé, code affiché, aucun secret en clair dans le stockage')
      pg.check('#codeAck'); pg.click('#codeDone')
      expect(pg.locator('#panel')).to_be_visible()
      expect(pg.locator('#sub-acc')).to_be_visible()
      ok('Panneau admin : Comptes visible')

      pg.locator('input[data-k=limit]').first.fill('40')
      pg.locator('input[data-k=limit]').first.dispatch_event('change')
      pg.click('.subnav [data-sub=data]'); expect(pg.locator('#sub-data')).to_be_visible()
      pg.click('.subnav [data-sub=sec]'); expect(pg.locator('#sub-sec')).to_be_visible()
      shot(pg, '3_panel_securite')
      ok('Sous-onglets Comptes / Données / Sécurité')

      pg.click('#logoutBtn')
      expect(pg.locator('#scr-login')).to_be_visible()
      expect(pg.locator('#panel')).to_be_hidden()
      ok('Déconnexion : panneau verrouillé')

      pg.fill('#li-user', 'dimitri'); pg.fill('#li-pw', 'mauvais2026x')
      pg.click('#scr-login button[type=submit]')
      expect(pg.locator('#li-err')).to_contain_text('incorrect', timeout=15000)
      shot(pg, '4_login_erreur')
      ok('Connexion refusée avec un mauvais mot de passe')
      pg.focus('#li-pw')
      pg.evaluate("window.dispatchEvent(new HashChangeEvent('hashchange'))")
      pg.wait_for_timeout(120)
      assert pg.evaluate('document.activeElement.id') == 'li-pw', 'focus volé'
      ok('Rafraîchissement sans vol de focus pendant la saisie')
      pg.fill('#li-pw', PW); pg.click('#scr-login button[type=submit]')
      expect(pg.locator('#panel')).to_be_visible(timeout=15000)
      assert pg.locator('input[data-k=limit]').first.input_value() == '40'
      ok('Connexion réussie, réglages conservés')

      pg.click('#logoutBtn')
      pg.click('#forgotLink')
      expect(pg.locator('#scr-reset')).to_be_visible()
      assert pg.evaluate('location.hash') == '#admin-reset'
      shot(pg, '5_reset')
      ok('Lien « Mot de passe oublié ? » -> #admin-reset')
      pg.fill('#rs-user', 'dimitri'); pg.fill('#rs-code', 'AAAA-BBBB-CCCC-DDDD')
      pg.fill('#rs-pw', PW2); pg.fill('#rs-pw2', PW2)
      pg.click('#scr-reset button[type=submit]')
      expect(pg.locator('#rs-err')).to_contain_text('incorrect', timeout=15000)
      pg.fill('#rs-code', code.lower())
      pg.click('#scr-reset button[type=submit]')
      expect(pg.locator('#scr-code')).to_be_visible(timeout=15000)
      code2 = pg.inner_text('#codeOut').strip()
      assert code2 != code
      pg.check('#codeAck'); pg.click('#codeDone')
      expect(pg.locator('#panel')).to_be_visible()
      ok('Réinitialisation par code : nouveau mot de passe + nouveau code')

      pg.click('#logoutBtn')
      pg.fill('#li-user', 'dimitri'); pg.fill('#li-pw', PW)
      pg.click('#scr-login button[type=submit]')
      expect(pg.locator('#li-err')).to_contain_text('incorrect', timeout=15000)
      pg.fill('#li-pw', PW2); pg.click('#scr-login button[type=submit]')
      expect(pg.locator('#panel')).to_be_visible(timeout=15000)
      ok('Ancien mot de passe refusé, nouveau accepté')

      # Expiration de session simulée
      pg.evaluate("sessionStorage.setItem('aqm.session', JSON.stringify({exp: Date.now() - 1}))")
      pg.click('nav [data-tab=dash]'); pg.click('nav [data-tab=admin]')
      expect(pg.locator('#scr-login')).to_be_visible()
      ok('Session expirée -> retour à la connexion')

      # Remise à zéro complète
      pg.click('#forgotLink'); pg.click('details.danger summary')
      pg.click('#fullWipe')
      expect(pg.locator('#rs-err')).to_contain_text('EFFACER')
      pg.fill('#wipeTxt', 'EFFACER'); pg.click('#fullWipe')
      expect(pg.locator('#fullWipe')).to_have_text('Confirmer ?')
      pg.click('#fullWipe')
      expect(pg.locator('#scr-setup')).to_be_visible()
      assert pg.evaluate("localStorage.getItem('aqm.admin')") is None
      ok('Remise à zéro complète (EFFACER + double confirmation)')

      pg.set_viewport_size({'width': 1280, 'height': 800})
      shot(pg, '6_desktop_setup')
  except Exception:
    pg.screenshot(path='/tmp/e2e_fail.png')
    print('ETAT err:', [pg.inner_text(x) for x in ['#li-err','#rs-err','#su-err']], 'hash', pg.evaluate('location.hash'))
    raise
  finally:
    b.close()

if errors:
    print('ERREURS CONSOLE:', errors); sys.exit(1)
print(f'{len(steps)} étapes E2E réussies, 0 erreur console')
