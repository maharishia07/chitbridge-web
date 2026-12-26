/* app/place-todolist.js — the new page of the word "todolist": empty until its lane writes it (the old page stands until it says CBPlaces.add).
 * OWNS      nothing yet
 * CALLED BY app/books-places.js (fetched only when the word is on)
 * FLOW      word on ──▶ this file ──▶ CBPlaces.add('todolist', paint)
 * CARD      16-finance/cb-accounts
 * ID        BKS001
 * OWNER     cb-accounting
 * RISK      ui
 */
'use strict';
