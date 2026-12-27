import 'dotenv/config';
import { reconcilePending } from '../src/lib/payments.ts';

reconcilePending()
  .then((result) => {
    console.log(`Reconciled pending donations: ${JSON.stringify(result)}`);
    process.exit(0);
  })
  .catch((error) => {
    console.error('Reconciliation failed:', error);
    process.exit(1);
  });
