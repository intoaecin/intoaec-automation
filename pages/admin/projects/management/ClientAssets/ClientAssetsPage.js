const { expect } = require('@playwright/test');
const BasePage = require('../../../../BasePage');
const ProjectNavigationPage = require('../../ProjectNavigationPage');
const ProjectProfilePage = require('../../ProjectProfilePage');
const {
  buildAssetRequestContext,
  syncContextToWorld,
  getContext,
  statusToRegex,
} = require('../../../resources/AssetRequest/assetRequestTestContext');

class ClientAssetsPage extends BasePage {
  constructor(page) {
    super(page);
    this.defaultTimeout = 120000;
    this.main = page.locator('main, [role="main"]').first();

    // Groups home is the project Assets landing page. Request Asset lives inside a group.
    this.createGroupButton = page.getByRole('button', { name: /^create\s*group$/i }).first();
    this.addItemsButton = page.getByRole('button', { name: /^add\s*items$/i }).first();
    this.groupSearchRegion = page
      .getByRole('search', { name: /search by group name/i })
      .first();
    this.groupSearchInput = page
      .getByRole('textbox', { name: /search by group name/i })
      .or(page.getByPlaceholder(/search by group name/i))
      .or(this.groupSearchRegion.locator('input:not([type="hidden"])'))
      .first();
    // PageLayout back control is an IconButton with aria-label "Back".
    this.backButton = page
      .getByRole('button', { name: /^back$/i })
      .or(page.locator('main, [role="main"], .app .main').getByRole('button', { name: /back/i }))
      .first();

    // Request Asset is a menu item under Add Items once a group is open.
    this.openRequestAssetButton = page
      .getByRole('menuitem', { name: /request\s*asset/i })
      .or(page.locator('button.MuiButton-contained').filter({ hasText: /request\s*asset/i }))
      .or(page.getByRole('button', { name: /request\s*asset/i }))
      .first();

    this.pickAssetDialog = page
      .getByRole('dialog')
      .filter({ hasText: /request\s*asset/i })
      .or(page.locator('.MuiDialog-root, .MuiModal-root, .MuiDrawer-root').filter({ hasText: /request\s*asset/i }))
      .first();

    this.selectAssetButton = page
      .locator('button.MuiButton-containedPrimary')
      .filter({ hasText: /^select\s*asset$/i })
      .or(page.getByRole('button', { name: /^select\s*asset$/i }))
      .first();

    this.selectedAssetsDialog = page
      .getByRole('dialog')
      .filter({ hasText: /selected\s*asset/i })
      .or(page.locator('.MuiDialog-root, .MuiModal-root, .MuiDrawer-root').filter({ hasText: /selected\s*asset/i }))
      .first();

    this.assetPickerSearch = page.getByPlaceholder(/search item name/i).first();

    // Groups home or an open group. Do NOT use "All Asset List" (collides with org Manage Assets).
    this.moduleReadyMarker = this.createGroupButton
      .or(this.addItemsButton)
      .or(this.groupSearchRegion)
      .first();

    this.actionMenu = page.locator('[role="menu"]').first();
    this.receiveReturnModal = page
      .locator('.MuiDialog-root, .MuiModal-root, .MuiDrawer-root')
      .filter({ hasText: /receive\s*asset|return\s*asset/i })
      .first();
    this.receivedByAutocomplete = page
      .getByLabel(/received\s*by/i)
      .or(page.locator('.MuiAutocomplete-root input').first())
      .or(page.getByRole('combobox').first())
      .first();
    this.collectButton = page
      .getByRole('button', { name: /^collect$/i })
      .or(page.locator('button').filter({ hasText: /^collect$/i }))
      .first();
    this.returnSubmitButton = page
      .getByRole('button', { name: /^return$/i })
      .or(page.locator('button.MuiButton-contained').filter({ hasText: /^return$/i }))
      .first();
    this.receiveReturnNotes = page
      .getByLabel(/notes?/i)
      .or(page.getByPlaceholder(/notes?/i))
      .or(page.locator('textarea'))
      .first();
    // Project Assets ExpandableSearch only — never header global "Search Anything in IntoAEC"
    this.listSearchRegion = page
      .getByRole('search', { name: /search\s*for\s*assets?/i })
      .or(page.locator('[role="search"]').filter({ has: page.getByPlaceholder(/search\s*for\s*assets?/i) }))
      .first();
    this.listSearchToggle = page
      .getByRole('button', { name: /search\s*for\s*assets?/i })
      .or(this.listSearchRegion.getByRole('button', { name: /search/i }))
      .or(
        page
          .locator('main, [role="main"], #app-content-scroll')
          .getByRole('button', { name: /^search$/i })
      )
      .first();
    this.searchInput = page
      .getByRole('textbox', { name: /search\s*for\s*assets?/i })
      .or(page.getByPlaceholder(/search\s*for\s*assets?/i))
      .or(this.listSearchRegion.locator('input:not([type="hidden"])'))
      .first();
    this.filterButton = page
      .getByRole('button', { name: /filter/i })
      .or(page.locator('[data-testid="FilterListIcon"], button:has([data-testid="FilterListIcon"])'))
      .first();
  }

  getRowActionButton(row) {
    return row
      .locator('button:has([data-testid="MoreVertIcon"])')
      .or(row.getByRole('button', { name: /more|action|options|menu/i }))
      .or(row.locator('button').last())
      .first();
  }

  getPickAssetModalScope() {
    if (this._pickAssetModalScope) {
      return this._pickAssetModalScope;
    }
    return this.pickAssetDialog.or(this.page.locator('body')).first();
  }

  async resolvePickAssetModalScope() {
    const scope = this.page
      .locator('.MuiDialog-root, .MuiModal-root, .MuiDrawer-root')
      .filter({ hasText: /request\s*asset/i })
      .or(this.page.locator('.MuiDialog-root, .MuiModal-root').filter({ has: this.selectAssetButton }))
      .first();

    await expect(
      scope
        .or(this.selectAssetButton)
        .or(this.assetPickerSearch)
        .or(scope.locator('table').filter({ hasText: /asset\s*name|asset\s*id/i }))
        .first()
    ).toBeVisible({ timeout: this.defaultTimeout });

    this._pickAssetModalScope = scope;
    return scope;
  }

  isOnOrgManageAssetsUrl() {
    return /\/asset-management(\/|$|\?)/i.test(String(this.page.url() || ''));
  }

  isOnProjectProfileAssetsUrl() {
    const url = String(this.page.url() || '');
    return (
      /\/(client|leadmanager)\/profile/i.test(url) &&
      (/tab=Assets/i.test(url) || /Assets/i.test(url))
    );
  }

  async isAssetsSurfaceVisible(timeout = 2000) {
    const groupsHome = await this.createGroupButton.isVisible({ timeout }).catch(() => false);
    if (groupsHome) {
      return true;
    }
    return this.addItemsButton.isVisible({ timeout: Math.min(timeout, 1500) }).catch(() => false);
  }

  async isOnClientAssetsModule() {
    // Org Manage Assets also shows "All Asset List" — never treat that as project Assets
    if (this.isOnOrgManageAssetsUrl()) {
      return false;
    }
    if (await this.isAssetsSurfaceVisible(2000)) {
      return true;
    }
    if (this.isOnProjectProfileAssetsUrl()) {
      return this.moduleReadyMarker.isVisible({ timeout: 2500 }).catch(() => false);
    }
    return false;
  }

  async isInsideAssetGroup(name) {
    const inside = await this.addItemsButton.isVisible({ timeout: 1500 }).catch(() => false);
    if (!inside) {
      return false;
    }
    if (!name) {
      return true;
    }
    return this.page
      .locator('.MuiTypography-h6')
      .filter({ hasText: name })
      .first()
      .isVisible({ timeout: 1500 })
      .catch(() => false);
  }

  async captureFirstProjectName() {
    const nav = new ProjectNavigationPage(this.page);
    // Do not use navigateToProjects() here. A sidebar label such as Procurement
    // used to look like a project profile and skip the Clients list entirely.
    await nav.openClientsProjectsList();
    const firstProjectHeader = this.page.getByRole('rowheader').filter({ visible: true }).first();
    await expect(firstProjectHeader).toBeVisible({ timeout: this.defaultTimeout });
    const projectName = ((await firstProjectHeader.innerText().catch(() => '')) || '').trim();
    if (!projectName) {
      throw new Error('[ClientAssetsPage] Could not read project name from projects list.');
    }
    console.log(`[ClientAssetsPage] Captured project name: ${projectName}`);
    return projectName;
  }

  /**
   * New project UI (sidebar): Client/project → ONSITE → Assets.
   * Returns true when Assets module appears after click.
   */
  async expandOnsiteAccordionIfCollapsed() {
    // Assets lives under accordion "05 — Onsite" (often collapsed: aria-expanded=false)
    const onsiteSummary = this.page
      .locator('.MuiAccordionSummary-root, [role="button"]')
      .filter({ hasText: /05\s*[—–-]?\s*Onsite|^\s*Onsite\s*$/i })
      .filter({ visible: true })
      .first();

    if (!(await onsiteSummary.isVisible({ timeout: 3000 }).catch(() => false))) {
      return false;
    }

    const expanded = await onsiteSummary.getAttribute('aria-expanded').catch(() => null);
    if (expanded !== 'true') {
      console.log('[ClientAssetsPage] Expanding Onsite accordion');
      await onsiteSummary.click({ force: true, timeout: 10000 }).catch(() => {});
      await this.page.waitForTimeout(600).catch(() => {});
    }
    return true;
  }

  async clickProjectAssetsMenuItem() {
    await this.expandOnsiteAccordionIfCollapsed();

    // Prefer the list item button that owns the "Assets" label (not intercepted by accordion headers)
    const assetsListItem = this.page
      .locator('.MuiListItemButton-root, .MuiListItem-root, [role="button"]')
      .filter({ has: this.page.locator('.MuiListItemText-primary, span').filter({ hasText: /^\s*Assets\s*$/i }) })
      .filter({ visible: true })
      .first()
      .or(
        this.page
          .locator('.MuiAccordion-root')
          .filter({ hasText: /Onsite/i })
          .locator('.MuiListItemButton-root, [role="button"]')
          .filter({ hasText: /^\s*Assets\s*$/i })
          .filter({ visible: true })
          .first()
      );

    if (await assetsListItem.isVisible({ timeout: 5000 }).catch(() => false)) {
      await assetsListItem.scrollIntoViewIfNeeded().catch(() => {});
      await assetsListItem.click({ force: true, timeout: 15000 });
      await this.page.waitForLoadState('domcontentloaded').catch(() => {});
      await this.page.waitForTimeout(800).catch(() => {});
      return true;
    }
    return false;
  }

  async openAssetsViaDeepLink() {
    const url = String(this.page.url() || '');
    if (!/\/(client|leadmanager)\/profile/i.test(url)) {
      return false;
    }
    const next = new URL(url);
    next.searchParams.set('tab', 'Assets');
    console.log(`[ClientAssetsPage] Deep-linking to Assets tab: ${next.toString()}`);
    await this.page.goto(next.toString(), { waitUntil: 'domcontentloaded' });
    await this.page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    return this.isAssetsSurfaceVisible(20000);
  }

  async openAssetsViaNewUiSideNav() {
    console.log('[ClientAssetsPage] Trying project menu Assets (ONSITE accordion)');

    try {
      // Fast path: deep-link when already on client/lead profile
      if (await this.openAssetsViaDeepLink()) {
        console.log('[ClientAssetsPage] Opened Assets via deep-link');
        return true;
      }

      if (await this.clickProjectAssetsMenuItem()) {
        if (
          (await this.isAssetsSurfaceVisible(10000)) ||
          /tab=Assets/i.test(String(this.page.url() || ''))
        ) {
          console.log('[ClientAssetsPage] Opened Assets via Onsite menu item');
          return true;
        }
      }
    } catch (err) {
      console.log(`[ClientAssetsPage] Onsite Assets navigation error: ${err.message}`);
    }

    console.log('[ClientAssetsPage] Onsite Assets menu path not successful');
    return false;
  }

  async openAssetsViaClassicProjectManagement() {
    console.log('[ClientAssetsPage] Opening project Assets from the profile URL');

    // Prefer deep-link whenever on profile URL (most reliable)
    if (await this.openAssetsViaDeepLink()) {
      return true;
    }

    try {
      if (await this.clickProjectAssetsMenuItem()) {
        if (await this.isAssetsSurfaceVisible(10000)) {
          return true;
        }
      }
    } catch (err) {
      console.log(`[ClientAssetsPage] Project Assets menu click failed: ${err.message}`);
    }

    await this.page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    return this.isAssetsSurfaceVisible(15000);
  }

  async navigateToClientAssets(world) {
    console.log('[ClientAssetsPage] Navigating to client project > Assets page');
    this._pickAssetModalScope = null;
    const nav = new ProjectNavigationPage(this.page);
    const profile = new ProjectProfilePage(this.page);

    // Always leave org Manage Assets before checking project Assets markers
    if (this.isOnOrgManageAssetsUrl()) {
      console.log('[ClientAssetsPage] Leaving org Manage Assets → Projects list');
      await nav.navigateToProjects();
      const projectName = await this.captureFirstProjectName();
      syncContextToWorld(world, { projectName });
      await nav.clickFirstProject();
      await this.page.waitForLoadState('domcontentloaded').catch(() => {});
      await this.page.waitForTimeout(1000).catch(() => {});
    } else if (await this.isOnClientAssetsModule()) {
      await this.finishAssetsLanding(world);
      return;
    } else if (!(await profile.isInsideProjectProfile())) {
      await nav.navigateToProjects();
      const projectName = await this.captureFirstProjectName();
      syncContextToWorld(world, { projectName });
      await nav.clickFirstProject();
      await this.page.waitForLoadState('domcontentloaded').catch(() => {});
      await this.page.waitForTimeout(1000).catch(() => {});
    } else if (!getContext(world).projectName) {
      syncContextToWorld(world, { projectName: await this.captureFirstProjectName().catch(() => '') });
    }

    if (await this.isOnClientAssetsModule()) {
      await this.finishAssetsLanding(world);
      return;
    }

    // Prefer New UI: project side menu → Assets (under ONSITE); else classic hub / deep-link
    const openedNewUi = await this.openAssetsViaNewUiSideNav();
    if (!openedNewUi) {
      const openedClassic = await this.openAssetsViaClassicProjectManagement();
      if (!openedClassic) {
        console.log('[ClientAssetsPage] Classic Assets open did not show the groups home yet — waiting in waitForModuleReady');
      }
    }

    await this.finishAssetsLanding(world);
  }

  async waitForModuleReady(world) {
    console.log('[ClientAssetsPage] Waiting for Assets module');
    await this.page.waitForLoadState('domcontentloaded').catch(() => {});
    await this.page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    await expect(this.moduleReadyMarker).toBeVisible({ timeout: this.defaultTimeout });
    if (world) {
      await this.captureProjectNameIfMissing(world);
    }
  }

  async finishAssetsLanding(world) {
    await this.waitForModuleReady(world);
    if (world && getContext(world).assetGroupName) {
      await this.openStoredAssetGroup(world);
    }
  }

  async captureProjectNameIfMissing(world) {
    if (getContext(world).projectName) {
      return;
    }

    const candidates = [
      this.page.getByText(/project\s*name\s*:/i).locator('xpath=following::*[1]').first(),
      this.main.locator('h1, h2, h3, span, p').filter({ hasText: /^[A-Z0-9][A-Z0-9_ -]+$/i }).first(),
    ];

    for (const candidate of candidates) {
      if (!(await candidate.isVisible({ timeout: 1500 }).catch(() => false))) {
        continue;
      }
      const text = ((await candidate.innerText().catch(() => '')) || '').trim().split('\n')[0].trim();
      if (text && !/project management|assets?|all assets|request asset/i.test(text)) {
        syncContextToWorld(world, { projectName: text });
        console.log(`[ClientAssetsPage] Captured project name from profile: ${text}`);
        return;
      }
    }
  }

  getRequestAssetPickerScope() {
    if (this._pickAssetModalScope) {
      return this._pickAssetModalScope;
    }

    return this.pickAssetDialog
      .or(this.page.locator('.MuiDialog-root, .MuiModal-root, .MuiDrawer-root').filter({ hasText: /request\s*asset/i }))
      .or(this.page.locator('.MuiDialog-root, .MuiModal-root').filter({ has: this.selectAssetButton }))
      .first();
  }

  getAssetPickerTable() {
    const scope = this.getRequestAssetPickerScope();
    return scope
      .locator('table')
      .filter({ hasText: /asset\s*name|category|asset\s*id/i })
      .first()
      .or(scope.locator('table').first());
  }

  getSelectedAssetsTable() {
    const scope = this.page
      .locator('.MuiDialog-root, .MuiModal-root, .MuiDrawer-root')
      .filter({ hasText: /selected\s*asset/i })
      .first();
    return scope
      .locator('table')
      .filter({ hasText: /requested\s*qty|apx\.?\s*return\s*time/i })
      .first()
      .or(scope.locator('table').first());
  }

  getPickAssetDialogRows() {
    const table = this.getAssetPickerTable();
    const checkboxRows = table.locator(
      'tbody tr:has(input[type="checkbox"]), tbody tr:has([role="checkbox"]), tbody tr:has(.MuiCheckbox-root)'
    );
    const assetIdRows = table.locator('tbody tr').filter({ hasText: /\bAS\d+\b/i });
    return checkboxRows.or(assetIdRows);
  }

  async countPickAssetDialogRows() {
    const rows = this.getPickAssetDialogRows();
    const count = await rows.count().catch(() => 0);
    if (count > 0) {
      return count;
    }

    const scope = this.getRequestAssetPickerScope();
    return scope.locator('tbody tr').filter({ hasText: /\bAS\d+\b/i }).count();
  }

  buildAssetGroupName() {
    return `Auto group ${Date.now()}`;
  }

  getGroupCard(name) {
    // Document order lists outer wrappers first. The card is the innermost box
    // that owns both the group name and its delete button.
    return this.page
      .locator('div')
      .filter({ has: this.page.getByText(name, { exact: true }) })
      .filter({ has: this.page.getByRole('button', { name: /delete group/i }) })
      .last();
  }

  getCreateGroupDialog() {
    return this.page.getByRole('dialog').filter({ hasText: /create group name/i }).first();
  }

  async expectToast(pattern) {
    await expect(
      this.page
        .locator('.Toastify__toast, .MuiSnackbar-root, [role="alert"]')
        .filter({ hasText: pattern })
        .first()
    ).toBeVisible({ timeout: this.defaultTimeout });
  }

  async openGroupSearch() {
    if (await this.groupSearchInput.isVisible({ timeout: 1500 }).catch(() => false)) {
      return this.groupSearchInput;
    }
    if (await this.groupSearchRegion.isVisible({ timeout: 5000 }).catch(() => false)) {
      await this.groupSearchRegion.click({ force: true }).catch(() => {});
    }
    await expect(this.groupSearchInput).toBeVisible({ timeout: this.defaultTimeout });
    return this.groupSearchInput;
  }

  async searchAssetGroups(term) {
    console.log(`[ClientAssetsPage] Searching asset groups for ${term}`);
    const input = await this.openGroupSearch();
    await input.click({ force: true }).catch(() => {});
    await input.press('Control+A').catch(() => {});
    await input.fill(String(term));
    await this.page.waitForTimeout(400).catch(() => {});
  }

  async clearAssetGroupSearch() {
    const input = await this.openGroupSearch().catch(() => null);
    if (!input) {
      return;
    }
    await input.fill('');
    const clearBtn = this.groupSearchRegion.getByRole('button', { name: /^clear$/i }).first();
    if (await clearBtn.isVisible({ timeout: 1000 }).catch(() => false)) {
      await clearBtn.click({ force: true }).catch(() => {});
    }
  }

  async commitInputValue(locator, value) {
    const text = String(value ?? '');
    await locator.click({ force: true });
    await locator.evaluate((el, next) => {
      const proto = el.tagName === 'TEXTAREA'
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (setter) setter.call(el, next);
      const tracker = el._valueTracker;
      if (tracker) tracker.setValue('');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, text);
    await expect(locator).toHaveValue(text, { timeout: 5000 });
  }

  async createAssetGroup(name) {
    console.log(`[ClientAssetsPage] Creating asset group ${name || '(blank)'}`);
    await expect(this.createGroupButton).toBeVisible({ timeout: this.defaultTimeout });
    await this.createGroupButton.click();
    const dialog = this.getCreateGroupDialog();
    await expect(dialog).toBeVisible({ timeout: this.defaultTimeout });
    const input = dialog.getByLabel(/group\s*name/i).or(dialog.getByRole('textbox')).first();
    await expect(input).toBeVisible({ timeout: this.defaultTimeout });
    if (name) {
      await this.commitInputValue(input, name);
    }
    await dialog.getByRole('button', { name: /^create\s*group$/i }).click();
    return dialog;
  }

  async createAssetGroupSuccessfully(world, name = this.buildAssetGroupName()) {
    const dialog = await this.createAssetGroup(name);
    const successToast = this.page
      .locator('.Toastify__toast, .MuiSnackbar-root, [role="alert"]')
      .filter({ hasText: /asset group created/i })
      .first();
    const errorToast = this.page
      .locator('.Toastify__toast, .MuiSnackbar-root, [role="alert"]')
      .filter({ hasText: /couldn.?t create the asset group|failed to create/i })
      .first();
    const card = this.getGroupCard(name);
    const deadline = Date.now() + this.defaultTimeout;

    while (Date.now() < deadline) {
      if (await errorToast.isVisible().catch(() => false)) {
        const text = ((await errorToast.innerText().catch(() => '')) || '').trim();
        throw new Error(`Asset group was not created: ${text || 'create failed'}`);
      }
      if (await dialog.getByText(/required field/i).isVisible().catch(() => false)) {
        throw new Error('Group name did not reach the create dialog, so Create Group stayed invalid.');
      }
      if (
        (await successToast.isVisible().catch(() => false))
        || (await card.isVisible().catch(() => false))
      ) {
        break;
      }
      await this.page.waitForTimeout(300);
    }

    await expect(card).toBeVisible({ timeout: this.defaultTimeout });
    if (world) {
      syncContextToWorld(world, { assetGroupName: name });
    }
    return name;
  }

  async submitBlankAssetGroup() {
    const dialog = await this.createAssetGroup('');
    await expect(dialog.getByText(/required field/i).first()).toBeVisible({ timeout: this.defaultTimeout });
    await expect(dialog).toBeVisible();
  }

  getFullGroupCard(name) {
    return this.page
      .locator('div')
      .filter({ has: this.page.getByText(name, { exact: true }) })
      .filter({ has: this.page.getByRole('button', { name: /delete group/i }) })
      .filter({ hasText: /requests\s*:/i })
      .last();
  }

  async renameAssetGroup(currentName, nextName) {
    console.log(`[ClientAssetsPage] Renaming asset group ${currentName} -> ${nextName}`);
    await this.clearAssetGroupSearch().catch(() => {});
    const card = this.getFullGroupCard(currentName);
    await expect(card).toBeVisible({ timeout: this.defaultTimeout });
    // Title click starts inline rename; card click would open the group.
    const title = card.getByText(currentName, { exact: true }).first();
    await title.click({ force: true });
    const editor = card.getByRole('textbox').first();
    await expect(editor).toBeVisible({ timeout: this.defaultTimeout });
    await this.commitInputValue(editor, nextName);
    const saveBtn = card
      .getByRole('button', { name: /^save$/i })
      .or(card.locator('button[aria-label*="save" i]'))
      .first();
    await expect(saveBtn).toBeVisible({ timeout: this.defaultTimeout });
    await saveBtn.click();

    const renamedCard = this.getFullGroupCard(nextName);
    const toast = this.page
      .locator('.Toastify__toast, .MuiSnackbar-root, [role="alert"]')
      .filter({ hasText: /asset group renamed/i })
      .first();
    await expect(async () => {
      const toastVisible = await toast.isVisible().catch(() => false);
      const cardVisible = await renamedCard.isVisible().catch(() => false);
      expect(toastVisible || cardVisible).toBeTruthy();
    }).toPass({ timeout: this.defaultTimeout, intervals: [500, 1000, 2000] });
    await expect(renamedCard).toBeVisible({ timeout: this.defaultTimeout });
  }

  async deleteAssetGroup(name) {
    console.log(`[ClientAssetsPage] Deleting asset group ${name}`);
    await this.clearAssetGroupSearch().catch(() => {});
    const card = this.getFullGroupCard(name);
    await expect(card).toBeVisible({ timeout: this.defaultTimeout });
    await card.getByRole('button', { name: /delete group/i }).click();
  }

  async expectAssetGroupDeleted(name) {
    const toast = this.page
      .locator('.Toastify__toast, .MuiSnackbar-root, [role="alert"]')
      .filter({ hasText: /asset group deleted/i })
      .first();
    const card = this.getFullGroupCard(name);
    await expect(async () => {
      const toastVisible = await toast.isVisible().catch(() => false);
      const cardGone =
        (await card.count().catch(() => 0)) === 0
        || !(await card.isVisible().catch(() => false));
      expect(toastVisible || cardGone).toBeTruthy();
    }).toPass({ timeout: this.defaultTimeout, intervals: [500, 1000, 2000] });
    await expect(card).toHaveCount(0);
  }

  async openAssetGroup(name) {
    console.log(`[ClientAssetsPage] Opening asset group ${name}`);
    if (await this.isInsideAssetGroup(name)) {
      return;
    }
    if (await this.addItemsButton.isVisible({ timeout: 1000 }).catch(() => false)) {
      await this.backButton.click();
      await expect(this.createGroupButton).toBeVisible({ timeout: this.defaultTimeout });
    }
    await this.searchAssetGroups(name);
    // The name and delete button sit in the card header. "Requests:" is in the
    // details row, and that click opens the group. The header box does not
    // contain the details, so the open target has to be the whole card.
    const card = this.page
      .locator('div')
      .filter({ has: this.page.getByText(name, { exact: true }) })
      .filter({ has: this.page.getByRole('button', { name: /delete group/i }) })
      .filter({ hasText: /requests\s*:/i })
      .last();
    await expect(card).toBeVisible({ timeout: this.defaultTimeout });
    await card.getByText(/requests\s*:/i).first().click();
    await expect(this.addItemsButton).toBeVisible({ timeout: this.defaultTimeout });
    await expect(this.page.locator('.MuiTypography-h6').filter({ hasText: name }).first()).toBeVisible({
      timeout: this.defaultTimeout,
    });
  }

  async openStoredAssetGroup(world) {
    const name = getContext(world).assetGroupName;
    if (!name) {
      return;
    }
    await this.openAssetGroup(name);
  }

  async returnToAssetGroups() {
    console.log('[ClientAssetsPage] Returning to asset groups');
    if (await this.createGroupButton.isVisible({ timeout: 1500 }).catch(() => false)) {
      return;
    }

    if (await this.backButton.isVisible({ timeout: 5000 }).catch(() => false)) {
      await this.backButton.click();
    } else {
      // Fallback: drop assetGroupId from the profile URL to land on groups home.
      const url = String(this.page.url() || '');
      if (/\/(client|leadmanager)\/profile/i.test(url)) {
        const next = new URL(url);
        next.searchParams.delete('assetGroupId');
        next.searchParams.set('tab', 'Assets');
        console.log(`[ClientAssetsPage] Deep-linking back to asset groups: ${next.toString()}`);
        await this.page.goto(next.toString(), { waitUntil: 'domcontentloaded' });
      }
    }

    await expect(this.createGroupButton).toBeVisible({ timeout: this.defaultTimeout });
  }

  async ensureAssetGroupOpen(world) {
    const storedName = world ? getContext(world).assetGroupName : '';
    if (storedName && (await this.isInsideAssetGroup(storedName))) {
      return storedName;
    }
    if (!(await this.createGroupButton.isVisible({ timeout: 2000 }).catch(() => false))) {
      if (await this.addItemsButton.isVisible({ timeout: 1500 }).catch(() => false)) {
        await this.returnToAssetGroups();
      }
    }
    await expect(this.createGroupButton).toBeVisible({ timeout: this.defaultTimeout });
    const name = storedName || (await this.createAssetGroupSuccessfully(world));
    if (storedName) {
      await this.openAssetGroup(storedName);
      return storedName;
    }
    await this.openAssetGroup(name);
    return name;
  }

  async openRequestAssetDialog(world) {
    console.log('[ClientAssetsPage] Opening Request Asset from the group Add Items menu');
    this._pickAssetModalScope = null;

    if (this.isOnOrgManageAssetsUrl()) {
      throw new Error(
        '[ClientAssetsPage] Still on org Manage Assets — cannot click project Request Asset. Navigate to project Assets first.'
      );
    }

    await this.ensureAssetGroupOpen(world);
    await expect(this.addItemsButton).toBeVisible({ timeout: this.defaultTimeout });
    await this.addItemsButton.click();
    const requestItem = this.page.getByRole('menuitem', { name: /request\s*asset/i }).first();
    await expect(requestItem).toBeVisible({ timeout: this.defaultTimeout });
    await requestItem.click();
    await this.resolvePickAssetModalScope();
    await this.page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    console.log('[ClientAssetsPage] Request Asset picker is open');
  }

  async verifyAssetsListedInRequestDialog() {
    console.log('[ClientAssetsPage] Verifying assets are listed in Request Asset dialog');
    await expect(this.getAssetPickerTable()).toBeVisible({ timeout: this.defaultTimeout });
    await expect(async () => {
      const count = await this.countPickAssetDialogRows();
      expect(count).toBeGreaterThan(0);
    }).toPass({ timeout: this.defaultTimeout, intervals: [1000, 2000, 4000] });
  }

  async readAssetNameFromRow(row) {
    const cells = row.locator('td');
    const cellCount = await cells.count().catch(() => 0);
    for (let i = 0; i < cellCount; i += 1) {
      const text = ((await cells.nth(i).innerText().catch(() => '')) || '').trim();
      if (text && !/^(bulk|individual|\d+|€|\$|owned|rented|as\d+)/i.test(text)) {
        return text.split('\n')[0].trim();
      }
    }
    const rowText = ((await row.innerText().catch(() => '')) || '').trim();
    return rowText.split('\n').map((line) => line.trim()).find(Boolean) || '';
  }

  async selectFirstListedAsset(world) {
    console.log('[ClientAssetsPage] Selecting first listed asset in Request Asset dialog');
    await this.verifyAssetsListedInRequestDialog();

    const firstRow = this.getPickAssetDialogRows().first();
    await expect(firstRow).toBeVisible({ timeout: this.defaultTimeout });

    const rowText = ((await firstRow.innerText().catch(() => '')) || '').trim();
    const assetName = await this.readAssetNameFromRow(firstRow);
    if (!assetName) {
      throw new Error('[ClientAssetsPage] Could not read asset name from request dialog listing.');
    }

    const assetTypeMatch = rowText.match(/\b(Bulk|Individual)\b/i);
    syncContextToWorld(world, buildAssetRequestContext({
      assetName,
      projectName: getContext(world).projectName,
      isBulkAsset: assetTypeMatch ? /bulk/i.test(assetTypeMatch[1]) : false,
    }));

    const checkbox = firstRow
      .locator('input[type="checkbox"]')
      .or(firstRow.getByRole('checkbox'))
      .or(firstRow.locator('.MuiCheckbox-root'))
      .first();
    await expect(checkbox).toBeVisible({ timeout: this.defaultTimeout });
    await checkbox.click({ force: true }).catch(async () => {
      await checkbox.check().catch(() => {});
    });

    console.log(`[ClientAssetsPage] Selected asset: ${assetName} (${getContext(world).isBulkAsset ? 'Bulk' : 'Individual'})`);
    return assetName;
  }

  async selectFirstListedAssetAndProceed(world) {
    await this.selectFirstListedAsset(world);
    await this.clickSelectAssetInRequestDialog();
  }

  async selectAssetByNameAndProceed(world, assetName) {
    console.log(`[ClientAssetsPage] Selecting asset by name: ${assetName}`);
    await this.verifyAssetsListedInRequestDialog();

    const search = this.assetPickerSearch;
    if (await search.isVisible({ timeout: 5000 }).catch(() => false) && assetName && assetName.length >= 3) {
      await search.fill(assetName);
      await this.page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
      await this.page.waitForTimeout(1000);
    }

    const row = this.getPickAssetDialogRows().filter({ hasText: assetName }).first()
      .or(this.getPickAssetDialogRows().first());
    await expect(row).toBeVisible({ timeout: this.defaultTimeout });

    const resolvedName = (await this.readAssetNameFromRow(row)) || assetName;
    const rowText = ((await row.innerText().catch(() => '')) || '').trim();
    const assetTypeMatch = rowText.match(/\b(Bulk|Individual)\b/i);
    syncContextToWorld(world, buildAssetRequestContext({
      assetName: resolvedName,
      projectName: getContext(world).projectName,
      isBulkAsset: assetTypeMatch ? /bulk/i.test(assetTypeMatch[1]) : false,
    }));

    const checkbox = row
      .locator('input[type="checkbox"]')
      .or(row.getByRole('checkbox'))
      .or(row.locator('.MuiCheckbox-root'))
      .first();
    await expect(checkbox).toBeVisible({ timeout: this.defaultTimeout });
    await checkbox.click({ force: true }).catch(async () => {
      await checkbox.check().catch(() => {});
    });

    await this.clickSelectAssetInRequestDialog();
    return resolvedName;
  }

  async clickSelectAssetInRequestDialog() {
    console.log('[ClientAssetsPage] Clicking Select Asset');
    await expect(this.selectAssetButton).toBeVisible({ timeout: this.defaultTimeout });
    await this.selectAssetButton.click();
    await expect(
      this.selectedAssetsDialog
        .or(this.page.locator('.MuiDialog-root, .MuiModal-root').filter({ hasText: /selected\s*asset/i }))
        .or(this.page.getByPlaceholder(/^duration$/i))
        .first()
    ).toBeVisible({ timeout: this.defaultTimeout });
  }

  async enterRequestedQuantityAndReturnTime(world) {
    const context = getContext(world);
    console.log('[ClientAssetsPage] Entering requested quantity and approximate return time');

    const table = this.getSelectedAssetsTable();
    await expect(table).toBeVisible({ timeout: this.defaultTimeout });
    const firstRow = table.locator('tbody tr').first();
    await expect(firstRow).toBeVisible({ timeout: this.defaultTimeout });

    const qtyInput = firstRow.locator('input[type="text"], input[type="number"]').first();
    if (context.isBulkAsset && (await qtyInput.isVisible({ timeout: 5000 }).catch(() => false))) {
      const isEnabled = await qtyInput.isEnabled().catch(() => false);
      if (isEnabled) {
        await qtyInput.click().catch(() => {});
        await qtyInput.fill(String(context.quantity));
        console.log(`[ClientAssetsPage] Filled bulk requested qty: ${context.quantity}`);
      }
    } else {
      console.log('[ClientAssetsPage] Individual asset — skipping qty entry');
    }

    const durationInput = table.getByPlaceholder(/^duration$/i).first();
    await expect(durationInput).toBeVisible({ timeout: this.defaultTimeout });
    await durationInput.click().catch(() => {});
    await durationInput.fill(String(context.returnDuration));
    console.log(`[ClientAssetsPage] Filled approximate return duration: ${context.returnDuration} ${context.returnDurationUnit}`);
  }

  async submitAssetRequest(world) {
    console.log('[ClientAssetsPage] Submitting asset request from Selected Asset(s) dialog');
    const modal = this.page
      .locator('.MuiDialog-root, .MuiModal-root, .MuiDrawer-root')
      .filter({ hasText: /selected\s*asset/i })
      .first();
    const submitButton = modal
      .locator('button.MuiButton-containedPrimary')
      .filter({ hasText: /^request\s*asset$/i })
      .or(modal.getByRole('button', { name: /^request\s*asset$/i }))
      .first();
    await expect(submitButton).toBeVisible({ timeout: this.defaultTimeout });
    await expect(submitButton).toBeEnabled({ timeout: this.defaultTimeout });
    await submitButton.click();
    await this.page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    if (world) {
      syncContextToWorld(world, { lastStatus: 'Requested' });
    }
  }

  async createPendingAssetRequestFromClientAssets(world) {
    await this.navigateToClientAssets(world);
    await this.openRequestAssetDialog(world);
    await this.selectFirstListedAssetAndProceed(world);
    await this.enterRequestedQuantityAndReturnTime(world);
    await this.submitAssetRequest(world);
  }

  getRequestRow(identifier) {
    return this.page
      .locator('tbody tr, .MuiDataGrid-row, [role="row"]')
      .filter({ hasText: identifier })
      .first();
  }

  async verifyRequestStatus(world, status) {
    const context = getContext(world);
    const rowKey = context.assetName || context.projectName;
    console.log(`[ClientAssetsPage] Verifying status "${status}" for ${rowKey}`);

    await this.page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    const row = this.getRequestRow(rowKey);
    const statusRegex = statusToRegex(status);

    await expect(async () => {
      const rowVisible = await row.isVisible().catch(() => false);
      const statusVisible = await row.getByText(statusRegex).first().isVisible().catch(() => false);
      const pageStatusVisible = await this.page.getByText(statusRegex).first().isVisible().catch(() => false);
      expect(rowVisible && (statusVisible || pageStatusVisible)).toBeTruthy();
    }).toPass({ timeout: 60000, intervals: [1000, 2000, 4000] });

    syncContextToWorld(world, { lastStatus: status });
  }

  async searchProjectAssets(term) {
    console.log(`[ClientAssetsPage] Searching project assets for ${term} (page ExpandableSearch only)`);

    if (!(await this.searchInput.isVisible({ timeout: 2000 }).catch(() => false))) {
      if (await this.listSearchToggle.isVisible({ timeout: 5000 }).catch(() => false)) {
        await this.listSearchToggle.click({ force: true });
      } else if (await this.listSearchRegion.isVisible({ timeout: 3000 }).catch(() => false)) {
        await this.listSearchRegion.click({ force: true }).catch(() => {});
      }
      await this.page.waitForTimeout(300).catch(() => {});
    }

    if (!(await this.searchInput.isVisible({ timeout: 8000 }).catch(() => false))) {
      console.log('[ClientAssetsPage] Page search not available — locating row without search');
      return;
    }

    const ph = ((await this.searchInput.getAttribute('placeholder').catch(() => '')) || '').trim();
    const aria = ((await this.searchInput.getAttribute('aria-label').catch(() => '')) || '').trim();
    if (/anything|intoaec/i.test(`${ph} ${aria}`)) {
      throw new Error(
        '[ClientAssetsPage] Refusing to use header global search. Use page "Search for Assets" only.'
      );
    }

    await this.searchInput.click({ force: true }).catch(() => {});
    await this.searchInput.press('Control+A').catch(() => {});
    await this.searchInput.fill(String(term));
    await this.searchInput.press('Enter').catch(() => {});
    await this.page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  }

  async openRowMenuForRequest(world) {
    const context = getContext(world);
    const rowKey = context.assetName;
    if (rowKey) {
      await this.searchProjectAssets(rowKey);
    }
    const row = this.getRequestRow(rowKey);
    await expect(row).toBeVisible({ timeout: this.defaultTimeout });
    await row.scrollIntoViewIfNeeded().catch(() => {});
    await row.hover().catch(() => {});
    const menuButton = this.getRowActionButton(row);
    await expect(menuButton).toBeVisible({ timeout: this.defaultTimeout });
    await menuButton.click();
    await expect(this.actionMenu).toBeVisible({ timeout: 10000 });
    return row;
  }

  async clickRequestRowMenuAction(world, actionRegex) {
    await this.openRowMenuForRequest(world);
    const menuItem = this.page
      .getByRole('menuitem', { name: actionRegex })
      .or(this.actionMenu.locator('[role="menuitem"]').filter({ hasText: actionRegex }))
      .or(this.actionMenu.getByText(actionRegex))
      .first();
    await expect(menuItem).toBeVisible({ timeout: this.defaultTimeout });
    await menuItem.click();
  }

  async selectReceivedByUser() {
    console.log('[ClientAssetsPage] Selecting Received by user');
    await expect(this.receiveReturnModal).toBeVisible({ timeout: this.defaultTimeout });

    // Scope ONLY inside the receive modal — avoid page pagination combobox ("10 row(s)")
    const autocomplete = this.receiveReturnModal
      .locator('.MuiAutocomplete-root input[role="combobox"]')
      .filter({ hasNotText: /row/i })
      .first()
      .or(this.receiveReturnModal.getByRole('combobox').filter({ hasNot: this.page.locator('[value*="row" i]') }).first())
      .or(this.receiveReturnModal.locator('input[role="combobox"]').nth(0));

    // Prefer the empty Received-by field (not pagination)
    const inputs = this.receiveReturnModal.locator('.MuiAutocomplete-root input[role="combobox"]');
    const count = await inputs.count().catch(() => 0);
    let target = autocomplete;
    for (let i = 0; i < count; i += 1) {
      const value = (await inputs.nth(i).inputValue().catch(() => '')) || '';
      if (!/row/i.test(value)) {
        target = inputs.nth(i);
        break;
      }
    }

    await expect(target).toBeVisible({ timeout: this.defaultTimeout });
    await target.click({ force: true });
    await this.page.waitForTimeout(500);

    const option = this.page
      .locator('[role="listbox"] [role="option"], .MuiAutocomplete-option')
      .filter({ visible: true })
      .first();

    if (await option.isVisible({ timeout: 10000 }).catch(() => false)) {
      await option.click();
    } else {
      await target.fill('a');
      await this.page.waitForTimeout(800);
      const fallback = this.page.locator('[role="listbox"] [role="option"], .MuiAutocomplete-option').first();
      await expect(fallback).toBeVisible({ timeout: this.defaultTimeout });
      await fallback.click();
    }
  }

  async receiveAssetRequest(world, { skipUser = false } = {}) {
    console.log('[ClientAssetsPage] Receiving asset request');
    await this.clickRequestRowMenuAction(world, /mark\s*as\s*receive|receive/i);
    await expect(this.receiveReturnModal).toBeVisible({ timeout: this.defaultTimeout });

    if (!skipUser) {
      await this.selectReceivedByUser();
    }

    await expect(this.collectButton).toBeVisible({ timeout: this.defaultTimeout });
    await this.collectButton.click();
    await this.page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});

    if (!skipUser) {
      syncContextToWorld(world, { lastStatus: 'ISSUED' });
    }
  }

  async receiveAssetWithoutUser(world) {
    await this.receiveAssetRequest(world, { skipUser: true });
    const toastVisible = await this.page
      .getByText(/required|received\s*by|select\s*user/i)
      .first()
      .isVisible({ timeout: 10000 })
      .catch(() => false);
    expect(toastVisible).toBeTruthy();
  }

  async returnAssetRequest(world, notes = 'Automation return notes') {
    console.log('[ClientAssetsPage] Returning asset request');
    await this.clickRequestRowMenuAction(world, /mark\s*as\s*return|return/i);
    await expect(this.receiveReturnModal).toBeVisible({ timeout: this.defaultTimeout });

    if (await this.receiveReturnNotes.isVisible({ timeout: 5000 }).catch(() => false)) {
      await this.receiveReturnNotes.fill(notes);
    }

    await expect(this.returnSubmitButton).toBeVisible({ timeout: this.defaultTimeout });
    await this.returnSubmitButton.click();
    await this.page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
    syncContextToWorld(world, { lastStatus: 'RETURN_INITIATED' });
  }

  async selectBulkAssetAndProceed(world) {
    console.log('[ClientAssetsPage] Selecting a bulk asset so quantity is editable');
    await this.verifyAssetsListedInRequestDialog();

    let row = this.getPickAssetDialogRows().filter({ hasText: /\bbulk\b/i }).first();
    if (!(await row.isVisible({ timeout: 4000 }).catch(() => false))) {
      console.log('[ClientAssetsPage] No bulk asset in picker — creating one');
      await this.page.keyboard.press('Escape').catch(() => {});
      await this.page.waitForTimeout(500).catch(() => {});
      process.env.ASSET_SKIP_ATTACHMENT = process.env.ASSET_SKIP_ATTACHMENT || '1';
      const AssetPage = require('../../../resources/Asset/AssetPage');
      const assetPage = new AssetPage(this.page);
      await assetPage.createAssetQuick({
        assetType: 'BULK',
        ownershipType: 'OWNED',
        availableQuantity: '10',
      });
      await this.navigateToClientAssets(world);
      await this.openRequestAssetDialog(world);
      await this.verifyAssetsListedInRequestDialog();
      row = this.getPickAssetDialogRows().filter({ hasText: /\bbulk\b/i }).first();
    }

    await expect(row).toBeVisible({ timeout: this.defaultTimeout });
    const resolvedName = (await this.readAssetNameFromRow(row)) || 'Bulk asset';
    syncContextToWorld(world, buildAssetRequestContext({
      assetName: resolvedName,
      projectName: getContext(world).projectName,
      isBulkAsset: true,
    }));

    const checkbox = row
      .locator('input[type="checkbox"]')
      .or(row.getByRole('checkbox'))
      .or(row.locator('.MuiCheckbox-root'))
      .first();
    await expect(checkbox).toBeVisible({ timeout: this.defaultTimeout });
    await checkbox.click({ force: true }).catch(async () => {
      await checkbox.check().catch(() => {});
    });
    await this.clickSelectAssetInRequestDialog();
  }

  async submitRequestWithInvalidQuantity(world) {
    console.log('[ClientAssetsPage] Submitting request with invalid quantity');
    await this.openRequestAssetDialog(world);
    // Individual quantity is disabled and fixed at 1; only bulk quantity can be set to 0.
    await this.selectBulkAssetAndProceed(world);

    const table = this.getSelectedAssetsTable();
    const qtyInput = table
      .locator('tbody tr')
      .first()
      .locator('input[name*="requestedQuantity" i], input[type="text"], input[type="number"]')
      .first();
    await expect(qtyInput).toBeVisible({ timeout: this.defaultTimeout });
    await expect(qtyInput).toBeEnabled({ timeout: this.defaultTimeout });
    await this.commitInputValue(qtyInput, '0');

    const modal = this.page
      .locator('.MuiDialog-root, .MuiModal-root, .MuiDrawer-root')
      .filter({ hasText: /selected\s*asset/i })
      .first();
    const submitButton = modal
      .locator('button.MuiButton-containedPrimary')
      .filter({ hasText: /^request\s*asset$/i })
      .first();
    await submitButton.click();

    const toastVisible = await this.page
      .locator('.Toastify__toast, .MuiSnackbar-root, [role="alert"]')
      .filter({ hasText: /please\s*fill|request\s*quantity|invalid|required/i })
      .first()
      .isVisible({ timeout: 15000 })
      .catch(() => false);
    expect(toastVisible).toBeTruthy();
  }

  async submitRequestWithoutSelection(world) {
    console.log('[ClientAssetsPage] Submitting request without selecting an asset');
    await this.openRequestAssetDialog(world);
    await expect(this.selectAssetButton).toBeVisible({ timeout: this.defaultTimeout });
    // Select Asset may be disabled with no selection; click if enabled, else assert disabled
    const enabled = await this.selectAssetButton.isEnabled().catch(() => false);
    if (enabled) {
      await this.selectAssetButton.click();
    }
    const blocked =
      !enabled ||
      (await this.page
        .getByText(/please\s*select\s*asset|select\s*at\s*least/i)
        .first()
        .isVisible({ timeout: 8000 })
        .catch(() => false));
    expect(blocked).toBeTruthy();
  }

  async verifyMenuActionAvailable(world, actionRegex, shouldExist = true) {
    await this.openRowMenuForRequest(world);
    const menuItem = this.page
      .getByRole('menuitem', { name: actionRegex })
      .or(this.actionMenu.getByText(actionRegex))
      .first();
    const visible = await menuItem.isVisible({ timeout: 5000 }).catch(() => false);
    expect(visible).toBe(shouldExist);
    await this.page.keyboard.press('Escape').catch(() => {});
  }
}

module.exports = ClientAssetsPage;
