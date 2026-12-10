import { getVerifiedProducts } from './_catalog.js';
import { priceVerifiedCart } from './_pricing.js';
export async function GET(): Promise<Response> {
  if (process.env.VERCEL_ENV !== 'preview' || process.env.VERCEL_GIT_COMMIT_REF !== 'paypal-sandbox' || process.env.PAYMENT_TEST_FIREBASE_PROJECT_ID !== 'wr-smile-test') return Response.json({error:'Not found'},{status:404});
  try { const items = [{productId:'sandbox-test-product', quantity:1}]; const products = await getVerifiedProducts(['sandbox-test-product']); const total = priceVerifiedCart(items, products, null); return Response.json({catalog:'ok',pricing:'ok',total}); }
  catch (error) { const message = error instanceof Error ? error.message : ''; const known=['Unable to verify product.','Product unavailable.','Invalid product size.','Invalid product color.','Invalid product material.','Insufficient stock.','Invalid order total.']; return Response.json({error:known.includes(message)?message:'Unexpected verification error'},{status:503}); }
}
