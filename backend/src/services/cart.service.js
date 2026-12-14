import { Logger } from '../logger/Logger.js';
import { BadRequestError } from '../errors/index.js';

export class CartService {
  constructor(cartRepository, productService, logger = null) {
    this.cartRepository = cartRepository;
    this.productService = productService;
    this.logger = logger ? logger.forContext('CartService') : new Logger('CartService');
  }

  _requireCartId(cartId) {
    if (!cartId || !String(cartId).trim()) {
      throw new BadRequestError('cartId is required');
    }
    return String(cartId).trim();
  }

  async getCart(cartId) {
    const id = this._requireCartId(cartId);
    this.logger.debug(`Retrieving cart: ${id}`);
    const cart = await this.cartRepository.getOrCreateCart(id);
    return {
      ...cart,
      items: (cart.items || []).map(item => ({
        ...item,
        imageUrl: item.imageUrl ?? null,
        thumbnailUrl: item.thumbnailUrl ?? null
      }))
    };
  }

  async addItem(cartId, productId, quantity = 1) {
    const id = this._requireCartId(cartId);
    if (!productId) {
      throw new BadRequestError('Product ID is required');
    }
    if (quantity <= 0) {
      throw new BadRequestError('Quantity must be greater than zero');
    }

    this.logger.info(`Adding item ${productId} (qty: ${quantity}) to cart ${id}`);
    const product = await this.productService.getProductById(productId);

    if (!product.isAvailable || product.stock < quantity) {
      throw new BadRequestError(`Cannot add to cart. Only ${product.stock} items in stock for "${product.name}".`);
    }

    const cart = await this.cartRepository.getOrCreateCart(id);
    const existingItemIndex = cart.items.findIndex(item => item.productId === productId);

    if (existingItemIndex > -1) {
      const newQty = cart.items[existingItemIndex].quantity + quantity;
      if (newQty > product.stock) {
        throw new BadRequestError(`Cannot add ${quantity} more. Stock limit of ${product.stock} reached.`);
      }
      cart.items[existingItemIndex].quantity = newQty;
      cart.items[existingItemIndex].totalPrice = newQty * product.apnaMartPrice;
      cart.items[existingItemIndex].imageUrl = product.imageUrl ?? null;
      cart.items[existingItemIndex].thumbnailUrl = product.thumbnailUrl ?? null;
    } else {
      cart.items.push({
        productId: product.id,
        name: product.name,
        price: product.apnaMartPrice,
        mrp: product.mrp,
        unit: product.unit,
        quantity: quantity,
        totalPrice: product.apnaMartPrice * quantity,
        imageUrl: product.imageUrl ?? null,
        thumbnailUrl: product.thumbnailUrl ?? null
      });
    }

    const updatedCart = await this.cartRepository.saveCart(cart);
    this.logger.info(`Cart ${id} updated. Total items: ${updatedCart.totalItems}, Subtotal: ₹${updatedCart.subtotal}`);
    return updatedCart;
  }

  async removeItem(cartId, productId) {
    const id = this._requireCartId(cartId);
    if (!productId) {
      throw new BadRequestError('Product ID is required');
    }
    this.logger.info(`Removing item ${productId} from cart ${id}`);
    const cart = await this.cartRepository.getOrCreateCart(id);
    cart.items = cart.items.filter(item => item.productId !== productId);
    return this.cartRepository.saveCart(cart);
  }

  async updateItem(cartId, productId, quantity) {
    const id = this._requireCartId(cartId);
    if (!productId) {
      throw new BadRequestError('Product ID is required');
    }
    if (!Number.isInteger(quantity) || quantity < 0) {
      throw new BadRequestError('Quantity must be a non-negative integer');
    }
    if (quantity === 0) {
      return this.removeItem(id, productId);
    }

    const product = await this.productService.getProductById(productId);
    if (!product.isAvailable || product.stock < quantity) {
      throw new BadRequestError(`Only ${product.stock} items in stock for "${product.name}".`);
    }

    const cart = await this.cartRepository.getOrCreateCart(id);
    const existingIndex = cart.items.findIndex(item => item.productId === productId);
    if (existingIndex === -1) {
      return this.addItem(id, productId, quantity);
    }

    cart.items[existingIndex].quantity = quantity;
    cart.items[existingIndex].totalPrice = quantity * product.apnaMartPrice;
    return this.cartRepository.saveCart(cart);
  }

  async clearCart(cartId, tx = null) {
    const id = this._requireCartId(cartId);
    this.logger.info(`Clearing cart ${id}`);
    return this.cartRepository.clearCart(id, tx);
  }
}
