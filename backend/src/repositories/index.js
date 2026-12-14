import { ProductRepository } from './product.repository.js';
import { StoreRepository } from './store.repository.js';
import { CartRepository } from './cart.repository.js';
import { OrderRepository } from './order.repository.js';
import { UserRepository } from './UserRepository.js';

export { BaseRepository } from './base.repository.js';
export { ProductRepository } from './product.repository.js';
export { StoreRepository } from './store.repository.js';
export { CartRepository } from './cart.repository.js';
export { OrderRepository } from './order.repository.js';
export { UserRepository } from './UserRepository.js';

export const productRepository = new ProductRepository();
export const storeRepository = new StoreRepository();
export const cartRepository = new CartRepository();
export const orderRepository = new OrderRepository();
export const userRepository = new UserRepository();
