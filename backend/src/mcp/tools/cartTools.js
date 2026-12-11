import { z } from 'zod';
import { UI_RESOURCES } from '../ui/buildUiResources.js';
import { resolveCartId } from '../requestContext.js';

export function registerCartTools(server, cartService) {
  server.registerTool(
    'manage_cart',
    {
      description: 'Manage shopping cart on Apna Mart: view items, add items, update item quantity, remove items, or clear cart',
      inputSchema: {
        action: z.enum(['view', 'add', 'update', 'remove', 'clear']).describe('Action to perform on the cart'),
        cartId: z.string().optional().describe('Unique cart identifier (defaults to client-scoped cart)'),
        productId: z.string().optional().describe('Product ID (required for "add", "update", and "remove")'),
        quantity: z.number().int().min(0).optional().default(1).describe('Quantity for "add" or target quantity for "update" (0 removes item)')
      },
      _meta: {
        ui: {
          resourceUri: UI_RESOURCES.cart.uri
        }
      }
    },
    async ({ action, cartId, productId, quantity }) => {
      const targetCartId = resolveCartId(cartId);
      try {
        let result;
        if (action === 'view') {
          result = await cartService.getCart(targetCartId);
        } else if (action === 'add') {
          if (!productId) {
            return { isError: true, content: [{ type: 'text', text: 'Product ID is required to add an item.' }] };
          }
          result = await cartService.addItem(targetCartId, productId, quantity);
        } else if (action === 'update') {
          if (!productId) {
            return { isError: true, content: [{ type: 'text', text: 'Product ID is required to update an item.' }] };
          }
          result = await cartService.updateItem(targetCartId, productId, quantity);
        } else if (action === 'remove') {
          if (!productId) {
            return { isError: true, content: [{ type: 'text', text: 'Product ID is required to remove an item.' }] };
          }
          result = await cartService.removeItem(targetCartId, productId);
        } else if (action === 'clear') {
          result = await cartService.clearCart(targetCartId);
        }

        const payload = { action, cart: result };
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(payload, null, 2)
            }
          ],
          structuredContent: payload
        };
      } catch (err) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Cart action "${action}" failed: ${err.message}` }]
        };
      }
    }
  );
}
