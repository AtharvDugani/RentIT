from django.test import TestCase
from rest_framework.test import APIClient

from devices.defaults import seed_default_catalog
from devices.models import Device
from .models import User


class ChatTests(TestCase):
    def setUp(self):
        seed_default_catalog()
        self.renter = User.objects.get(email='demo.user@rentit.in')
        self.device = Device.objects.get(slug='macbook-air-m3')
        self.owner = self.device.owner
        self.renter_client = APIClient()
        self.renter_client.force_authenticate(user=self.renter)
        self.owner_client = APIClient()
        self.owner_client.force_authenticate(user=self.owner)

    def test_renter_owner_chat_and_price_negotiation_persists(self):
        res = self.renter_client.post(
            '/api/chat/send',
            {
                'device': self.device.slug,
                'body': 'Is the MagSafe charger original? Can you do ₹220/day for 30 days?',
                'proposed_daily_rate': 220,
            },
            format='json',
        )
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()['recipient_id'], self.owner.user_id)

        owner_threads = self.owner_client.get('/api/chat/threads')
        self.assertEqual(owner_threads.status_code, 200)
        threads = owner_threads.json()['threads']
        self.assertEqual(len(threads), 1)
        self.assertEqual(threads[0]['perspective'], 'owner')
        self.assertEqual(threads[0]['counterpart_role'], 'Renter / Buyer')
        self.assertEqual(threads[0]['unread_count'], 1)
        self.assertEqual(threads[0]['messages'][0]['proposed_daily_rate'], 220.0)

        renter_threads = self.renter_client.get('/api/chat/threads')
        self.assertEqual(renter_threads.status_code, 200)
        self.assertEqual(renter_threads.json()['threads'][0]['perspective'], 'renter')
        self.assertEqual(renter_threads.json()['threads'][0]['counterpart_role'], 'Owner')

        reply = self.owner_client.post(
            '/api/chat/send',
            {
                'device': self.device.slug,
                'recipient_id': self.renter.user_id,
                'body': 'Yes, original 35W MagSafe included. Approved!',
            },
            format='json',
        )
        self.assertEqual(reply.status_code, 201)


class UnifiedConversationTwoAccountTests(TestCase):
    def setUp(self):
        seed_default_catalog()
        self.account_a = User.objects.create_user(
            email='ishan.lister@rentit.in',
            password='password123',
            name='Ishan Chaturvedi',
            phone='9800000001',
            address='Pune, IN',
        )
        self.account_b = User.objects.create_user(
            email='sonal.renter@rentit.in',
            password='password123',
            name='Sonal Fulkar',
            phone='9800000002',
            address='Mumbai, IN',
        )
        self.lister_client = APIClient()
        self.lister_client.force_authenticate(user=self.account_a)
        self.renter_client = APIClient()
        self.renter_client.force_authenticate(user=self.account_b)

        # Account A publishes MacBook Neo
        create_res = self.lister_client.post(
            '/api/products/',
            {
                'id': 'macbook-neo-test',
                'name': 'MacBook Neo',
                'category': 'laptops',
                'originalPrice': 75000,
                'buyPrice': 65000,
                'dailyRate': 210,
                'ageMonths': 2,
                'condition': 'Like new condition',
                'gallery': [
                    'https://res.cloudinary.com/demo/image/upload/front.png',
                    'https://res.cloudinary.com/demo/image/upload/back.png',
                    'https://res.cloudinary.com/demo/image/upload/side.png',
                ],
            },
            format='json',
        )
        self.assertEqual(create_res.status_code, 201)
        self.device = Device.objects.get(slug='macbook-neo-test')

    def test_full_two_account_unified_chat_negotiation_and_ownership_lock(self):
        # 1 & 8: Account B starts conversation -> Account B reopens listing -> still 1 conversation (no duplicate)
        s1 = self.renter_client.post('/api/chat/start', {'device': self.device.slug}, format='json')
        self.assertEqual(s1.status_code, 201)
        conv_id = s1.json()['conversation_id']

        s2 = self.renter_client.post('/api/chat/start', {'device': self.device.slug}, format='json')
        self.assertEqual(s2.status_code, 200)
        self.assertEqual(s2.json()['conversation_id'], conv_id)

        # 9 & 10: Account A (owner) cannot chat, negotiate, buy, rent, or checkout own listing via API
        self.assertEqual(self.lister_client.post('/api/chat/start', {'device': self.device.slug}, format='json').status_code, 403)
        self.assertEqual(
            self.lister_client.post('/api/chat/send', {'device': self.device.slug, 'body': 'self', 'proposed_daily_rate': 100}, format='json').status_code,
            403,
        )
        self.assertEqual(self.lister_client.post('/api/orders/', {'device': self.device.slug, 'order_type': 'SALE'}, format='json').status_code, 403)
        self.assertEqual(self.lister_client.post('/api/orders/', {'device': self.device.slug, 'order_type': 'RENTAL', 'days': 15}, format='json').status_code, 403)
        self.assertEqual(
            self.lister_client.post('/api/checkout/initiate', {'items': [{'id': self.device.slug, 'mode': 'rent'}]}, format='json').status_code,
            403,
        )

        # 2: Normal chronological messages between B and A
        m1 = self.renter_client.post('/api/chat/send', {'conversation_id': conv_id, 'body': 'Hi, is MacBook Neo available?'}, format='json')
        self.assertEqual(m1.status_code, 201)
        m2 = self.lister_client.post('/api/chat/send', {'conversation_id': conv_id, 'body': 'Yes, it is available!'}, format='json')
        self.assertEqual(m2.status_code, 201)

        # 3 & 4a: Account B submits negotiation request (₹160/d) -> Account A rejects it
        neg1 = self.renter_client.post(
            '/api/chat/send',
            {'conversation_id': conv_id, 'body': 'Can you do 160/day?', 'proposed_daily_rate': 160, 'rental_days': 15},
            format='json',
        )
        self.assertEqual(neg1.status_code, 201)
        neg1_id = neg1.json()['message_id']

        # Self-accept attempt by sender (Account B) must fail with 403
        self.assertEqual(
            self.renter_client.post('/api/chat/respond-offer', {'message_id': neg1_id, 'action': 'accept'}, format='json').status_code,
            403,
        )

        rej = self.lister_client.post('/api/chat/respond-offer', {'message_id': neg1_id, 'action': 'reject', 'note': 'Too low'}, format='json')
        self.assertEqual(rej.status_code, 200)
        self.assertEqual(rej.json()['offer']['offer_status'], 'REJECTED')
        self.assertEqual(rej.json()['event']['message_type'], 'OFFER_REJECTED')

        # Responding again to an already-rejected offer fails with 409
        self.assertEqual(
            self.lister_client.post('/api/chat/respond-offer', {'message_id': neg1_id, 'action': 'accept'}, format='json').status_code,
            409,
        )

        # 4b: Account B submits second offer (₹175/d) -> Account A sends Counteroffer (₹190/d)
        neg2 = self.renter_client.post(
            '/api/chat/send',
            {'conversation_id': conv_id, 'body': 'How about 175/day?', 'proposed_daily_rate': 175, 'rental_days': 20},
            format='json',
        )
        self.assertEqual(neg2.status_code, 201)
        neg2_id = neg2.json()['message_id']

        ctr = self.lister_client.post(
            '/api/chat/respond-offer',
            {'message_id': neg2_id, 'action': 'counteroffer', 'counter_price': 190},
            format='json',
        )
        self.assertEqual(ctr.status_code, 200)
        self.assertEqual(ctr.json()['offer']['offer_status'], 'COUNTERED')
        counter_id = ctr.json()['event']['message_id']
        self.assertEqual(ctr.json()['event']['message_type'], 'COUNTEROFFER')
        self.assertEqual(ctr.json()['event']['proposed_daily_rate'], 190.0)

        # 4c: Account B accepts Account A's counteroffer -> places order at ₹190/day!
        acc = self.renter_client.post('/api/chat/respond-offer', {'message_id': counter_id, 'action': 'accept'}, format='json')
        self.assertEqual(acc.status_code, 200)
        self.assertEqual(acc.json()['offer']['offer_status'], 'ACCEPTED')

        ord_res = self.renter_client.post('/api/chat/place-order', {'message_id': counter_id, 'duration_days': 20}, format='json')
        self.assertEqual(ord_res.status_code, 201)
        self.assertEqual(ord_res.json()['daily_rate'], 190.0)

        # 5, 6, 7: Both accounts see identical chronological thread + notifications linked to conversation_id
        a_threads = self.lister_client.get('/api/chat/threads').json()['threads']
        b_threads = self.renter_client.get('/api/chat/threads').json()['threads']
        self.assertEqual(len(a_threads), 1)
        self.assertEqual(len(b_threads), 1)
        self.assertEqual(a_threads[0]['conversation_id'], conv_id)
        self.assertEqual(b_threads[0]['conversation_id'], conv_id)
        self.assertEqual(len(a_threads[0]['messages']), len(b_threads[0]['messages']))
        self.assertEqual(
            [m['message_type'] for m in a_threads[0]['messages']],
            ['TEXT', 'TEXT', 'NEGOTIATION_REQUEST', 'OFFER_REJECTED', 'NEGOTIATION_REQUEST', 'COUNTEROFFER', 'OFFER_ACCEPTED', 'RENTAL_EVENT'],
        )

        # Verify notifications include conversation_id & mark-read clears unread counts
        b_act = self.renter_client.get('/api/account/activity').json()
        self.assertTrue(any(n['conversation_id'] == conv_id for n in b_act['notifications']))
        self.assertGreater(b_threads[0]['unread_count'], 0)
        self.renter_client.post('/api/chat/read', {'conversation_id': conv_id}, format='json')
        b_threads_after = self.renter_client.get('/api/chat/threads').json()['threads']
        self.assertEqual(b_threads_after[0]['unread_count'], 0)
