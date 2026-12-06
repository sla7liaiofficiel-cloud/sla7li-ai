
import { redirect } from 'next/navigation';
import { eq, desc } from 'drizzle-orm';

import { openDb } from '@/lib/db';
import { getCraftsmanSession } from '@/lib/craftsman-auth';
import { serviceOrders } from '@/lib/schema';
import { signOutCraftsman } from '@/actions/craftsman-auth';

const statusLabels: Record<string, string> = {
  new: 'طلب جديد',
  accepted: 'تم قبول الطلب',
  in_progress: 'الخدمة جارية',
  completed: 'مكتمل',
  cancelled: 'ملغى'
};

export default async function CraftsmanDashboardPage() {
  const account = await getCraftsmanSession();

  if (!account) {
    redirect('/craftsman/login');
  }

  const db = await openDb();

  const orders = await db
    .select()
    .from(serviceOrders)
    .where(eq(serviceOrders.craftsmanId, account.craftsmanId))
    .orderBy(desc(serviceOrders.createdAt));

  return (
    <main className="container stack" style={{ paddingTop: 32, paddingBottom: 48 }}>
      <header className="stack">
        <p className="text-small">لوحة تحكم الصنايعي</p>
        <h1>مرحبا {account.name}</h1>
        <p>هنا غادي تلقى طلبات الخدمة الخاصة بك.</p>

        <form action={signOutCraftsman}>
          <button type="submit" className="site-button">
            تسجيل الخروج
          </button>
        </form>
      </header>

      <section className="stack">
        <h2>طلبات الخدمة ({orders.length})</h2>

        {orders.length === 0 ? (
          <p>ما عندك حتى طلب خدمة دابا.</p>
        ) : (
          <div className="stack">
            {orders.map(order => (
              <article
                key={order.id}
                className="card stack"
                style={{
                  padding: 16,
                  border: '1px solid var(--border)',
                  borderRadius: 12
                }}
              >
                <h3>طلب خدمة</h3>

                <p>
                  <strong>الزبون:</strong> {order.customerName}
                </p>

                <p>
                  <strong>الهاتف:</strong> {order.customerPhone}
                </p>

                <p>
                  <strong>المدينة:</strong> {order.city}
                </p>

                <p>
                  <strong>الخدمة:</strong> {order.serviceDescription}
                </p>

                <p>
                  <strong>المبلغ:</strong> {Number(order.serviceAmount).toFixed(2)} درهم
                </p>

                <p>
                  <strong>نصيب المنصة (10%):</strong>{' '}
                  {Number(order.platformFeeAmount).toFixed(2)} درهم
                </p>

                <p>
                  <strong>نصيبك:</strong>{' '}
                  {Number(order.craftsmanAmount).toFixed(2)} درهم
                </p>

                <p>
                  <strong>حالة الطلب:</strong>{' '}
                  {statusLabels[order.status] ?? order.status}
                </p>

                <p className="text-small">
                  تاريخ الطلب:{' '}
                  {new Date(order.createdAt).toLocaleDateString('ar-MA')}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
