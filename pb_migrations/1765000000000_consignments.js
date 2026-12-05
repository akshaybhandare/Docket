migrate(
  (app) => {
    const consignments = new Collection({
      name: 'consignments',
      type: 'base',
      fields: [
        { name: 'customer', type: 'text', required: true, min: 1, max: 200 },
        { name: 'deadline', type: 'date', required: true },
        { name: 'archived', type: 'bool', defaultValue: false },
      ],
      listRule: '',
      viewRule: '',
      createRule: '',
      updateRule: '',
      deleteRule: '',
    })
    app.save(consignments)
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('consignments'))
    } catch {
      // already removed
    }
  }
)
