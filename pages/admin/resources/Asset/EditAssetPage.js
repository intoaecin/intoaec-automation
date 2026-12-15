const { expect } = require('@playwright/test');
const AssetPage = require('./AssetPage');

class EditAssetPage extends AssetPage {
  constructor(page) {
    super(page);
  }
  async createAssetForEditing() {
    process.env.ASSET_SKIP_ATTACHMENT = process.env.ASSET_SKIP_ATTACHMENT || '1';
    await this.navigateToManageAssets();
    await this.startCreateFlow();
    await this.fillAssetForm();
    if (!this.shouldSkipAttachment()) {
      await this.attachDocumentManuallyAndWait();
    }
    await this.submitCreateForm();
    await this.verifyAssetCreatedSuccessfully();
  }

  async openEditForCreatedAsset() {
    console.log(`[EditAssetPage] Opening edit menu for ${this.assetData.name}`);
    await this.searchForAsset(this.assetData.name);

    const row = this.getAssetRow(this.assetData.name);
    await expect(row).toBeVisible({ timeout: this.defaultTimeout });
    await row.scrollIntoViewIfNeeded().catch(() => {});
    await row.hover().catch(() => {});

    const actionButton = this.getRowActionButton(row);
    await expect(actionButton).toBeVisible({ timeout: this.defaultTimeout });
    await actionButton.click();

    await expect(this.actionMenu).toBeVisible({ timeout: this.defaultTimeout });
    await expect(this.editMenuItem).toBeVisible({ timeout: this.defaultTimeout });
    await this.editMenuItem.click();

    await expect(this.assetFormHeading).toBeVisible({ timeout: this.defaultTimeout });
    await expect(this.assetNameInput).toBeVisible({ timeout: this.defaultTimeout });
  }

  async editAllAssetFields() {
    this.editedAssetData = this.buildEditAssetData();
    // Keep assetData in sync so ensureRequiredCreateFields does not restore the old name.
    this.assetData = { ...this.assetData, ...this.editedAssetData };
    console.log(`[EditAssetPage] Editing asset to ${this.editedAssetData.name}`);
    await this.fillAssetFields(this.editedAssetData);
  }

  async submitAssetUpdate() {
    console.log('[EditAssetPage] Submitting asset update');
    await this.ensureRequiredCreateFields(this.editedAssetData || this.assetData);
    await expect(this.updateButton).toBeVisible({ timeout: this.defaultTimeout });
    await expect(this.updateButton).toBeEnabled({ timeout: this.defaultTimeout });
    await this.updateButton.click();
    await this.page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  }

  async verifyAssetUpdatedSuccessfully() {
    const edited = this.editedAssetData;
    await this.navigateToManageAssets();
    await expect(async () => {
      await this.searchForAsset(edited.name);
      const updatedRow = this.getAssetRow(edited.name);
      await expect(updatedRow).toBeVisible({ timeout: 5000 });
      const categoryVisible = await updatedRow
        .getByText(edited.category, { exact: false })
        .first()
        .isVisible()
        .catch(() => false);
      expect(categoryVisible).toBeTruthy();
    }).toPass({ timeout: 60000, intervals: [1000, 2000, 4000] });
  }

  async verifyEditedValuesInForm() {
    console.log('[EditAssetPage] Verifying edited values in the asset form');
    await this.searchForAsset(this.editedAssetData.name);
    const row = this.getAssetRow(this.editedAssetData.name);
    await expect(row).toBeVisible({ timeout: this.defaultTimeout });

    const actionButton = this.getRowActionButton(row);
    await expect(actionButton).toBeVisible({ timeout: this.defaultTimeout });
    await actionButton.click();
    await expect(this.editMenuItem).toBeVisible({ timeout: this.defaultTimeout });
    await this.editMenuItem.click();

    await expect(this.assetNameInput).toHaveValue(this.editedAssetData.name, {
      timeout: this.defaultTimeout,
    });
    await expect(this.assetCategoryInput).toHaveValue(this.editedAssetData.category, {
      timeout: this.defaultTimeout,
    });
    await expect(this.descriptionInput).toHaveValue(this.editedAssetData.description, {
      timeout: this.defaultTimeout,
    });

    await this.scrollUntilVisible(this.unitCostInput, 'unit cost');
    await expect(this.unitCostInput).toHaveValue(this.editedAssetData.unitCost, {
      timeout: this.defaultTimeout,
    });

    await this.scrollUntilVisible(this.notesInput, 'notes');
    await expect(this.notesInput).toHaveValue(this.editedAssetData.notes, {
      timeout: this.defaultTimeout,
    });
  }
}

module.exports = EditAssetPage;
