migrate(
  (app) => {
    const consignments = app.findCollectionByNameOrId('consignments')

    const orders = new Collection({
      name: 'orders',
      type: 'base',
      fields: [
        { name: 'title', type: 'text', required: true, min: 1, max: 300 },
        { name: 'note', type: 'text', max: 5000 },
        {
          name: 'status',
          type: 'select',
          required: true,
          values: ['YET_TO_START', 'IN_PROGRESS', 'FINISHED'],
          defaultValue: 'YET_TO_START',
        },
        { name: 'deadline', type: 'date' },
        {
          name: 'consignment',
          type: 'relation',
          collectionId: consignments.id,
          maxSelect: 1,
          cascadeDelete: false,
        },
        {
          name: 'photos',
          type: 'file',
          maxSelect: 10,
          maxSize: 10485760,
          thumbSizes: '80x80,300x300',
        },
      ],
      listRule: '',
      viewRule: '',
      createRule: '',
      updateRule: '',
      deleteRule: '',
    })
    app.save(orders)
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('orders'))
    } catch {
      // already removed
    }
  }
)
