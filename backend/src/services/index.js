import { productRepository, storeRepository, cartRepository, orderRepository } from '../repositories/index.js';
import { defaultLogger } from '../logger/Logger.js';

import { ProductService } from './product.service.js';
import { StoreService } from './store.service.js';
import { CartService } from './cart.service.js';
import { OrderService } from './order.service.js';

export { ProductService } from './product.service.js';
export { StoreService } from './store.service.js';
export { CartService } from './cart.service.js';
export { OrderService } from './order.service.js';

export const productService = new ProductService(productRepository, defaultLogger);
export const storeService = new StoreService(storeRepository, defaultLogger);
export const cartService = new CartService(cartRepository, productService, defaultLogger);
export const orderService = new OrderService(orderRepository, productService, storeService, cartService, defaultLogger);
