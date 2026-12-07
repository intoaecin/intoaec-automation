// api-tests/clients/customer-support/CatalogClient.js
// Statuses, priorities and tags share one contract shape in Leadmanager
// (handlers/customized-customer-support-{status,priority,tags}.ts), so one
// client is configured per catalog instead of three near-identical classes.

const { BaseApiClient } = require('../BaseApiClient');

const CATALOGS = {
  status: {
    path: '/customized-customer-support-status',
    singular: 'STATUS',
    plural: 'STATUSES',
    idField: 'customerSupportStatusId',
    nameField: 'customerSupportStatusValue',
    orderField: 'customerSupportStatusOrder',
    idsField: 'customerSupportStatusIds',
    updateListField: 'customerSupportStatuses',
    supportsReassign: true,
  },
  priority: {
    path: '/customized-customer-support-priority',
    singular: 'PRIORITY',
    plural: 'PRIORITIES',
    idField: 'customerSupportPriorityId',
    nameField: 'customerSupportPriorityValue',
    orderField: 'customerSupportPriorityOrder',
    idsField: 'customerSupportPriorityIds',
    updateListField: 'customerSupportPriorities',
    supportsReassign: true,
  },
  tag: {
    path: '/customized-customer-support-tags',
    singular: 'TAG',
    plural: 'TAGS',
    idField: 'customerSupportTagId',
    nameField: 'customerSupportTagName',
    orderField: null,
    idsField: 'customerSupportTagIds',
    updateListField: 'customerSupportTags',
    supportsReassign: false,
  },
};

class CatalogClient extends BaseApiClient {
  /** @param {'status'|'priority'|'tag'} kind */
  constructor(request, kind) {
    const meta = CATALOGS[kind];
    if (!meta) throw new Error(`Unknown catalog "${kind}"`);
    super(request, meta.path);
    this.kind = kind;
    this.meta = meta;
  }

  event(action, plural = true) {
    return `${action}_CUSTOMIZED_CUSTOMER_SUPPORT_${plural ? this.meta.plural : this.meta.singular}`;
  }

  /** Response codes look like CUSTOMIZED_CS_STATUS_CREATED / CUSTOMIZED_CS_STATUSES_RETRIEVED. */
  code(suffix, plural = false) {
    return `CUSTOMIZED_CS_${plural ? this.meta.plural : this.meta.singular}_${suffix}`;
  }

  /** `name` maps to the catalog's value/name field; extra keys (colorCode, order) pass through. */
  add(name, extra = {}) {
    return this.post(this.event('ADD', false), { [this.meta.nameField]: name, ...extra });
  }

  list({ isGetAll } = {}) {
    return this.post(this.event('GET'), isGetAll === undefined ? {} : { isGetAll });
  }

  /** items: [{ id, name?, colorCode?, isActive?, order? }] → bulk patch. */
  update(items) {
    const { idField, nameField, orderField, updateListField } = this.meta;
    const rows = items.map(({ id, name, order, ...rest }) => ({
      [idField]: id,
      ...(name !== undefined ? { [nameField]: name } : {}),
      ...(order !== undefined && orderField ? { [orderField]: order } : {}),
      ...rest,
    }));
    return this.post(this.event('UPDATE'), { [updateListField]: rows });
  }

  /** reassign: { oldId: newId } (status and priority only). */
  delete(ids, reassign) {
    return this.post(this.event('DELETE'), {
      [this.meta.idsField]: ids,
      ...(reassign && this.meta.supportsReassign ? { reassign } : {}),
    });
  }

  checkUsage(id) {
    return this.post(`CHECK_CUSTOMIZED_CUSTOMER_SUPPORT_${this.meta.singular}_USAGE`, {
      [this.meta.idField]: id,
    });
  }

  idOf(row) {
    return row?.[this.meta.idField];
  }

  nameOf(row) {
    return row?.[this.meta.nameField];
  }
}

module.exports = { CatalogClient, CATALOGS };
