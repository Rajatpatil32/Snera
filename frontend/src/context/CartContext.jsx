import React, { createContext, useContext, useReducer, useEffect, useRef, useState, useCallback } from 'react';
import { trackGrowth } from '../utils/growth';

const CartContext = createContext();
const initialState = { items: [], isOpen: false };

// Restore before the first render so checkout never sees an empty cart during
// startup and Strict Mode cannot overwrite a saved cart with the empty default.
function restoreCart(state) {
  try {
    const items = JSON.parse(localStorage.getItem('snera_cart'));
    if (Array.isArray(items)) {
      const valid = items.filter(item => item?.key && item.id && Number.isFinite(item.price)
        && Number.isInteger(item.qty) && item.qty > 0);
      return { ...state, items: valid };
    }
  } catch { /* Storage may be unavailable or contain invalid JSON. */ }
  return state;
}

function cartReducer(state, action) {
  switch (action.type) {
    case 'ADD': {
      const { product, size, qty = 1, colour, price } = action.payload;
      if (product.productType === 'digital-invitation' || product.slug === 'personalized-video-invitation') return state; // digital purchase has its own fulfillment flow
      // Key includes colour so same product in different colours = separate line items
      const colourKey = colour?.name || '';
      const pack = action.payload.pack;
      const key = `${product._id}_${size}_${colourKey}` + (pack ? "_"+crypto.randomUUID() : "");
      const exists = state.items.find(i => i.key === key);

      // Use the explicit per-unit price if passed (accounts for size price add-ons),
      // otherwise fall back to the product's base price.
      const unitPrice = price != null ? price : product.price;

      if (exists) {
        return {
          ...state,
          items: state.items.map(i => i.key === key ? { ...i, qty: i.qty + qty } : i),
        };
      }
      return {
        ...state,
        items: [...state.items, {
          key,
          id:         product._id,
          name:       product.name,
          category:   product.category || '',     // lets checkout recognise customised gifts
          price:      unitPrice,
          size,
          qty,
          // Colour info (null for products without colour groups)
          colour:     colour?.name  || null,
          colourHex:  colour?.hex   || null,
          // Image: use the active colour's first image, fall back to product primary
          image:      colour?.image || product.images?.[0] || null,
          glyph:      product.glyph || '◈',
          // Measurements entered at checkout (filled later, stored here for order payload)
          measurements: null,
          // Customised gifts: instructions typed at checkout
          pack,
          customisation: action.payload.summary || '',
          customisationLater: !!pack?.later,
        }],
      };
    }

    case 'REMOVE':
      return { ...state, items: state.items.filter(i => i.key !== action.payload) };

    case 'CHANGE_QTY': {
      const { key, delta } = action.payload;
      return {
        ...state,
        items: state.items
          .map(i => i.key === key ? { ...i, qty: i.qty + delta } : i)
          .filter(i => i.qty > 0),
      };
    }

    case 'SET_MEASUREMENTS': {
      const { key, measurements } = action.payload;
      return {
        ...state,
        items: state.items.map(i => i.key === key ? { ...i, measurements } : i),
      };
    }

    case 'SET_CUSTOMISATION': {
      const { key, customisation, customisationLater } = action.payload;
      return {
        ...state,
        items: state.items.map(i => i.key === key ? { ...i, customisation, customisationLater } : i),
      };
    }

    case 'CLEAR':
      return { ...state, items: [] };

    case 'OPEN':
      return { ...state, isOpen: true };

    case 'CLOSE':
      return { ...state, isOpen: false };

    default:
      return state;
  }
}

export function CartProvider({ children }) {
  const [state, reduce] = useReducer(cartReducer, initialState, restoreCart);
  const dispatch = useCallback(action => {
    reduce(action);
    if (action.type === 'ADD') trackGrowth('cart', action.payload.product._id, action.payload.product.slug);
  }, []);
  const savedItems = useRef(state.items);
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    if (savedItems.current === state.items) return;
    try {
      localStorage.setItem('snera_cart', JSON.stringify(state.items));
      savedItems.current = state.items;
    } catch { /* Keep the in-memory cart usable if storage is full or blocked. */ }
  }, [state.items]);

  const toast = useCallback((msg) => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, msg }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 2800);
  }, []);

  const total = state.items.reduce((s, i) => s + i.price * i.qty, 0);
  const count = state.items.reduce((s, i) => s + i.qty, 0);

  return (
    <CartContext.Provider value={{ ...state, total, count, dispatch, toast, toasts }}>
      {children}
    </CartContext.Provider>
  );
}

export const useCart = () => useContext(CartContext);

