import test from 'node:test';
import assert from 'node:assert/strict';

import { prisma } from '../src/db/prisma.js';
import { NotFoundError, BadRequestError, ConflictError } from '../src/errors/index.js';
import { Logger } from '../src/logger/Logger.js';
import { ProductRepository, StoreRepository, CartRepository, OrderRepository } from '../src/repositories/index.js';
import { ProductService, StoreService, CartService, OrderService } from '../src/services/index.js';
import { createMcpServer } from '../src/mcp/index.js';
import { runWithMcpContext, resolveCartId } from '../src/mcp/requestContext.js';
import {
  createJwtTokenVerifier,
  createSelfHostedTokenVerifier,
  hashPassword,
  mintUserTokens,
  verifyPassword
} from '../src/services/auth.service.js';
import { InvalidTokenError } from '@modelcontextprotocol/sdk/server/auth/errors.js';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { UI_RESOURCES, getUiHtml } from '../src/mcp/ui/buildUiResources.js';

test.after(async () => {
  await prisma.$disconnect();
});

test('1. Error Hierarchy test', () => {
  const notFound = new NotFoundError('Product', 'prod_xyz');
  assert.equal(notFound.statusCode, 404);
  assert.equal(notFound.isOperational, true);
  assert.match(notFound.message, /prod_xyz/);

  const badReq = new BadRequestError('Invalid input');
  assert.equal(badReq.statusCode, 400);
});

test('2. Logger tests', () => {
  const logger = new Logger('TestContext', 'debug');
  assert.equal(logger.context, 'TestContext');
  const subLogger = logger.forContext('SubService');
  assert.equal(subLogger.context, 'SubService');
});

test('3. Repositories test', async () => {
  const productRepo = new ProductRepository();
  const products = await productRepo.findAll();
  assert.ok(products.length >= 10);

  const atta = await productRepo.findById('prod_atta_001');
  assert.ok(atta);
  assert.equal(atta.brand, 'Aashirvaad');
  assert.ok('imageUrl' in atta && 'thumbnailUrl' in atta);
  assert.ok(atta.imageUrl?.startsWith('https://'));
  assert.ok(atta.thumbnailUrl?.startsWith('https://'));

  const masala = await productRepo.findById('prod_masala_005');
  assert.ok(masala);
  assert.equal(masala.imageUrl, null);
  assert.equal(masala.thumbnailUrl, null);

  const storeRepo = new StoreRepository();
  const stores = await storeRepo.findByPincode('834001');
  assert.ok(stores.length > 0);
});

test('4. Product and Store Services business logic', async () => {
  const productRepo = new ProductRepository();
  const storeRepo = new StoreRepository();
  const productService = new ProductService(productRepo);
  const storeService = new StoreService(storeRepo);

  const searchResults = await productService.searchProducts({ query: 'Mustard' });
  assert.equal(searchResults.items.length, 1);
  assert.equal(searchResults.items[0].id, 'prod_oil_004');
  assert.ok('imageUrl' in searchResults.items[0] && 'thumbnailUrl' in searchResults.items[0]);
  assert.equal(searchResults.pagination.total, 1);
  assert.equal(searchResults.facets.brands[0].name, 'Fortune');

  const paginated = await productService.searchProducts({ sortBy: 'price_asc', page: 1, limit: 3 });
  assert.equal(paginated.items.length, 3);
  assert.equal(paginated.pagination.limit, 3);
  assert.ok(paginated.pagination.hasNextPage);
  assert.ok(paginated.items[0].apnaMartPrice <= paginated.items[1].apnaMartPrice);
  assert.ok(paginated.facets.categories.length > 0);
  assert.ok(paginated.facets.priceRange.max >= paginated.facets.priceRange.min);

  const brandFiltered = await productService.searchProducts({ brand: 'Amul' });
  assert.ok(brandFiltered.items.length >= 2);
  assert.ok(brandFiltered.items.every(p => p.brand === 'Amul'));

  const categories = await productService.listCategories();
  assert.ok(categories.includes('Staples & Grains'));

  const serviceable = await storeService.checkServiceability('834001');
  assert.equal(serviceable.isServiceable, true);
  assert.ok(serviceable.store);

  const nonServiceable = await storeService.checkServiceability('110001');
  assert.equal(nonServiceable.isServiceable, false);
});

test('5. Cart, Order Review Confirmation, and Scoping Flow', async () => {
  const productRepo = new ProductRepository();
  const storeRepo = new StoreRepository();
  const cartRepo = new CartRepository();
  const orderRepo = new OrderRepository();

  const productService = new ProductService(productRepo);
  const storeService = new StoreService(storeRepo);
  const cartService = new CartService(cartRepo, productService);
  const orderService = new OrderService(orderRepo, productService, storeService, cartService);

  const testCartId = `cart_test_${Date.now()}`;

  await cartService.addItem(testCartId, 'prod_atta_001', 2);
  const cart = await cartService.getCart(testCartId);
  assert.equal(cart.items.length, 1);
  assert.equal(cart.totalItems, 2);
  assert.equal(cart.subtotal, 239 * 2);
  assert.ok('imageUrl' in cart.items[0] && 'thumbnailUrl' in cart.items[0]);

  const review = await orderService.previewOrder({
    cartId: testCartId,
    customerName: 'Aman Sharma',
    customerPhone: '9876543210',
    deliveryAddress: 'House 14, Circular Road, Ranchi',
    pincode: '834001',
    paymentMethod: 'CASH_ON_DELIVERY'
  });
  assert.equal(review.requiresConfirmation, true);
  assert.equal(review.totalAmount, 239 * 2 + 25);
  assert.equal(review.store.city, 'Ranchi');

  const cartStillPresent = await cartService.getCart(testCartId);
  assert.equal(cartStillPresent.items.length, 1);

  const order = await orderService.createOrder({
    cartId: testCartId,
    customerName: 'Aman Sharma',
    customerPhone: '9876543210',
    deliveryAddress: 'House 14, Circular Road, Ranchi',
    pincode: '834001',
    paymentMethod: 'CASH_ON_DELIVERY'
  });

  assert.ok(order.id.startsWith('ord_apm_'));
  assert.equal(order.status, 'CONFIRMED');
  assert.equal(order.items.length, 1);

  const clearedCart = await cartService.getCart(testCartId);
  assert.equal(clearedCart.items.length, 0);

  const tracking = await orderService.trackOrder(order.id, '9876543210');
  assert.equal(tracking.status, 'CONFIRMED');

  await assert.rejects(
    () => orderService.trackOrder(order.id, '9999999999'),
    NotFoundError
  );
});

test('6. MCP Server Initialization, Prompts, and UI Resources', () => {
  const mcpServer = createMcpServer();
  assert.ok(mcpServer);
  assert.ok(mcpServer._registeredTools.search_products);
  assert.ok(mcpServer._registeredTools.place_order);
  assert.ok(mcpServer._registeredTools.check_delivery_serviceability);
  assert.ok(mcpServer._registeredTools.manage_cart);
  assert.ok(mcpServer._registeredTools.track_order);

  assert.equal(mcpServer._registeredTools.search_products._meta?.ui?.resourceUri, UI_RESOURCES.products.uri);
  assert.equal(mcpServer._registeredTools.manage_cart._meta?.ui?.resourceUri, UI_RESOURCES.cart.uri);
  assert.equal(mcpServer._registeredTools.place_order._meta?.ui?.resourceUri, UI_RESOURCES.order.uri);
  assert.equal(mcpServer._registeredTools.track_order._meta?.ui?.resourceUri, UI_RESOURCES.track.uri);

  assert.ok(mcpServer._registeredPrompts.plan_weekly_groceries);
  assert.ok(mcpServer._registeredPrompts.check_pincode_and_order);
  assert.ok(mcpServer._registeredPrompts.reorder_essentials);

  for (const [key, def] of Object.entries(UI_RESOURCES)) {
    assert.ok(mcpServer._registeredResources[def.uri], `Missing UI resource ${def.uri}`);
    const html = getUiHtml(key);
    assert.ok(html.includes('<!doctype html>'));
    assert.ok(html.includes('<div id="app"></div>'));
    assert.ok(html.includes('ui/initialize'));
  }
});

test('7. Concurrent last-item purchase allows only one order and rejects the second as out of stock', async () => {
  const productRepo = new ProductRepository();
  const storeRepo = new StoreRepository();
  const cartRepo = new CartRepository();
  const orderRepo = new OrderRepository();

  const productService = new ProductService(productRepo);
  const storeService = new StoreService(storeRepo);
  const cartService = new CartService(cartRepo, productService);
  const orderService = new OrderService(orderRepo, productService, storeService, cartService);

  const suffix = Date.now();
  const tempProductId = `prod_race_test_${suffix}`;
  const cartA = `cart_race_a_${suffix}`;
  const cartB = `cart_race_b_${suffix}`;
  const createdOrderIds = [];

  await prisma.product.create({
    data: {
      id: tempProductId,
      name: 'Limited Edition Ghee (500ml)',
      category: 'Dairy & Bakery',
      brand: 'Amul',
      mrp: 350,
      apnaMartPrice: 320,
      discountPercentage: 9,
      unit: '500 ml',
      stock: 1,
      isAvailable: true,
      description: 'Concurrency test item with stock = 1'
    }
  });

  try {
    await cartService.addItem(cartA, tempProductId, 1);
    await cartService.addItem(cartB, tempProductId, 1);

    const results = await Promise.allSettled([
      orderService.createOrder({
        cartId: cartA,
        customerName: 'User One',
        customerPhone: '9876543211',
        deliveryAddress: 'Lane 1, Ranchi',
        pincode: '834001',
        paymentMethod: 'CASH_ON_DELIVERY'
      }),
      orderService.createOrder({
        cartId: cartB,
        customerName: 'User Two',
        customerPhone: '9876543212',
        deliveryAddress: 'Lane 2, Ranchi',
        pincode: '834001',
        paymentMethod: 'CASH_ON_DELIVERY'
      })
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    assert.equal(fulfilled.length, 1, 'Exactly one concurrent buyer should succeed');
    assert.equal(rejected.length, 1, 'Exactly one concurrent buyer should fail');
    assert.ok(rejected[0].reason instanceof ConflictError);
    assert.match(rejected[0].reason.message, /out of stock/i);

    createdOrderIds.push(fulfilled[0].value.id);

    const finalProduct = await productRepo.findById(tempProductId);
    assert.equal(finalProduct.stock, 0);
    assert.equal(finalProduct.isAvailable, false);
  } finally {
    if (createdOrderIds.length > 0) {
      await prisma.order.deleteMany({ where: { id: { in: createdOrderIds } } });
    }
    await cartRepo.delete(cartA);
    await cartRepo.delete(cartB);
    await prisma.product.delete({ where: { id: tempProductId } }).catch(() => {});
  }
});

test('8. Request-scoped MCP context isolates default carts per client', async () => {
  assert.equal(resolveCartId(undefined), 'default_user_cart');

  await runWithMcpContext({ cartId: 'vscode' }, async () => {
    assert.equal(resolveCartId(undefined), 'vscode');
    assert.equal(resolveCartId('default_user_cart'), 'vscode');
    assert.equal(resolveCartId('custom_cart_1'), 'custom_cart_1');
  });

  await runWithMcpContext({ cartId: 'claude' }, async () => {
    assert.equal(resolveCartId(undefined), 'claude');
  });
});

test('9. MCP OAuth 2.1 JWT verifier validates audience, scopes, and rejects wrong audience', async () => {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const publicJwk = await exportJWK(publicKey);
  publicJwk.kid = 'test-key-1';
  publicJwk.alg = 'RS256';

  const expectedAudience = 'https://mcp-apnamart.onrender.com/mcp';
  const issuerUrl = 'https://auth.apnamart.test/';

  const verifier = createJwtTokenVerifier({
    issuerUrl,
    expectedAudience,
    jwks: createLocalJWKSet({ keys: [publicJwk] })
  });

  const validJwt = await new SignJWT({ scope: 'mcp cart:write' })
    .setProtectedHeader({ alg: 'RS256', kid: 'test-key-1' })
    .setIssuer(issuerUrl)
    .setAudience(expectedAudience)
    .setSubject('user_42')
    .setExpirationTime('10m')
    .sign(privateKey);

  const authInfo = await verifier.verifyAccessToken(validJwt);
  assert.equal(authInfo.extra.userId, 'user_42');
  assert.deepEqual(authInfo.scopes, ['mcp', 'cart:write']);
  assert.equal(authInfo.resource, expectedAudience);

  const wrongAudJwt = await new SignJWT({ scope: 'mcp' })
    .setProtectedHeader({ alg: 'RS256', kid: 'test-key-1' })
    .setIssuer(issuerUrl)
    .setAudience('https://other-server.example.com/mcp')
    .setSubject('user_42')
    .setExpirationTime('10m')
    .sign(privateKey);

  await assert.rejects(
    () => verifier.verifyAccessToken(wrongAudJwt),
    InvalidTokenError
  );
});

test('10. Self-hosted password hashing and HS256 OAuth token minting/verification', async () => {
  const hash = hashPassword('secret123');
  assert.equal(verifyPassword('secret123', hash), true);
  assert.equal(verifyPassword('wrongpass', hash), false);

  const issuerUrl = 'https://mcp-apnamart.onrender.com';
  const expectedAudience = 'https://mcp-apnamart.onrender.com/mcp';
  const jwtSecret = 'unit-test-secret-key';

  const tokens = await mintUserTokens({
    user: { id: 'user_abc123', email: 'aman@example.com', name: 'Aman Sharma' },
    clientId: 'client_xyz',
    scopes: ['mcp'],
    resource: expectedAudience,
    issuerUrl,
    jwtSecret
  });

  const verifier = createSelfHostedTokenVerifier({
    issuerUrl,
    expectedAudience,
    jwtSecret
  });

  const authInfo = await verifier.verifyAccessToken(tokens.access_token);
  assert.equal(authInfo.extra.userId, 'user_abc123');
  assert.equal(authInfo.extra.email, 'aman@example.com');
  assert.deepEqual(authInfo.scopes, ['mcp']);

  await assert.rejects(
    () => verifier.verifyAccessToken(tokens.refresh_token),
    InvalidTokenError
  );
});
