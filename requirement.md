Requirements Update
Self-hosted and mobile-first
• The app remains fully self-hosted on your local PC, mini-PC, or NAS, accessible over LAN and optionally through Tailscale.
• The same React app adapts to:
  • Desktop: swimlane board
  • Tablet/mobile: touch-friendly floor cards, drawer becomes full screen
• It will be installable as a PWA for workshop phones and tablets.

Archive behavior
Add fields to consignments:

archived: boolean
ready_at: datetime
delivered_at: datetime

Rules:

1. When all garments are FINISHED, set ready_at.
2. Show Ready for Pickup prominently on the active board.
3. The user can manually choose Mark Delivered / Archive, with Undo.
4. A background archive check moves consignments to Archive once they have been fully finished for 30 days.
5. Archived consignments remain searchable, editable, and restorable, but are excluded from the normal active board.

The Archive screen supports date, customer, and text search, plus a Restore to Active action.

Solid global search
Add a persistent search control in the app header with a keyboard shortcut, such as ⌘K / Ctrl+K.

It searches across:

• Customer name and phone
• Consignment ID
• Garment title
• Garment notes and stitching notes
• Measurement values where useful
• Archived and active records

Search results should group by Customer, Consignment, and Garment, with matching text highlighted. Selecting a result opens the relevant consignment or garment drawer directly.

Editing
Both detail levels become editable.

Consignment editing

• Customer
• Batch deadline
• Add, remove, or reorder garment orders
• Archive / restore state

Order editing

• Garment title
• Status
• Individual deadline
• Stitching description / notes
• Garment measurement overrides
• Add photos from camera, gallery, file picker, or clipboard paste
• Delete photos
• Edit photo caption or description

Selecting either a consignment or garment opens the detail drawer. The drawer loads full detail only when opened, keeping the main board quick.

Photos and notes
• Main board cards display only a small primary thumbnail and concise indicators such as photo count and notes presence.
• Full photos, descriptions, attachments, measurements, and notes load in the selected consignment or garment drawer.
• Gallery images open in a full-screen lightbox on mobile and desktop.
• Image uploads are compressed and thumbnail-ready before board rendering.

Performance requirements
To keep the app fast:

• Load only active consignment summaries for the main board.
• Lazy-load full order detail, notes, measurements, and original images when a drawer opens.
• Serve thumbnails in the board, not full-resolution images.
• Paginate or virtualize archive and large search result lists.
• Debounce server search, around 150 to 250ms, while keeping recent local results responsive.
• Use optimistic updates for status movement, edits, archiving, and restoration.
• Subscribe only to the currently relevant PocketBase collections for realtime updates.
• Lazy-load heavier UI pieces such as the drawer, lightbox, image editor, and archive screen.

Updated MVP acceptance criteria
The initial release must now also allow users to:

1. Search active and archived customers, consignments, and garments.
2. Edit consignments and garment orders without recreating them.
3. Add, remove, and edit image descriptions.
4. View all garment details, images, measurements, and notes only after selecting the consignment or order.
5. Auto-archive fully finished consignments after 30 days.
6. Browse, search, restore, and edit archived work.
7. Use the complete workflow comfortably on a phone or tablet.
8. Keep main-board interactions quick even with a growing archive and many images.