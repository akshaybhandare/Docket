migrate(
  (app) => {
    for (const name of ['consignments', 'orders']) {
      const collection = app.findCollectionByNameOrId(name)
      collection.fields.add(
        new Field({ name: 'created', type: 'autodate', onCreate: true, onUpdate: false, hidden: false, system: false }),
        new Field({ name: 'updated', type: 'autodate', onCreate: true, onUpdate: true, hidden: false, system: false }),
      )
      app.save(collection)
    }
  },
  (app) => {
    for (const name of ['consignments', 'orders']) {
      try {
        const collection = app.findCollectionByNameOrId(name)
        collection.fields.removeByName('created')
        collection.fields.removeByName('updated')
        app.save(collection)
      } catch {
        // collection missing — nothing to roll back
      }
    }
  }
)
