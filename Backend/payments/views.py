import hashlib
import hmac
import json
import uuid
from decimal import Decimal, InvalidOperation

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Notification, User
from .models import WalletTransaction


def _wallet_limits():
    return {
        'min_topup': int(getattr(settings, 'RENTIT_MIN_WALLET_TOPUP', 100)),
        'max_topup': int(getattr(settings, 'RENTIT_MAX_WALLET_TOPUP', 100000)),
        'max_balance': int(getattr(settings, 'RENTIT_MAX_WALLET_BALANCE', 250000)),
    }


def _gateway_secret():
    return (settings.RAZORPAY_KEY_SECRET or settings.RENTIT_GATEWAY_SIGNING_KEY).encode('utf-8')


def _sign_payment(gateway_order_id, gateway_payment_id):
    msg = f"{gateway_order_id}|{gateway_payment_id}".encode('utf-8')
    return hmac.new(_gateway_secret(), msg, hashlib.sha256).hexdigest()


def _serialize_tx(tx):
    return {
        'tx_id': tx.tx_id,
        'tx_type': tx.tx_type,
        'tx_type_label': tx.get_tx_type_display(),
        'amount': float(tx.amount),
        'balance_after': float(tx.balance_after),
        'status': tx.status,
        'payment_method': tx.payment_method,
        'gateway_order_id': tx.gateway_order_id,
        'gateway_payment_id': tx.gateway_payment_id,
        'description': tx.description,
        'order_id': tx.order_id,
        'created_at': tx.created_at.isoformat(),
        'verified_at': tx.verified_at.isoformat() if tx.verified_at else None,
    }


class WalletOverviewAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        txs = WalletTransaction.objects.filter(user=request.user)[:50]
        return Response({
            'wallet_balance': float(request.user.wallet_balance),
            'currency': 'INR',
            'withdrawable': False,
            'policy_note': 'Wallet balance can be used for rentals and security deposits. Deposit refunds are credited here automatically and are non-withdrawable.',
            'limits': _wallet_limits(),
            'gateway': {
                'provider': 'razorpay' if settings.RAZORPAY_KEY_ID else 'rentit_verified_gateway',
                'key_id': settings.RAZORPAY_KEY_ID or None,
                'methods': [
                    {'id': 'UPI', 'label': 'UPI (GPay / PhonePe / BHIM)'},
                    {'id': 'NETBANKING', 'label': 'NetBanking'},
                    {'id': 'CARD_TOKENIZED', 'label': 'Credit / Debit Card (Gateway Tokenized)'},
                ],
            },
            'transactions': [_serialize_tx(tx) for tx in txs],
        })


class WalletTopupInitiateAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        limits = _wallet_limits()
        try:
            amount = Decimal(str(request.data.get('amount', 0))).quantize(Decimal('0.01'))
        except (InvalidOperation, TypeError, ValueError):
            return Response({'message': 'Enter a valid top-up amount.'}, status=status.HTTP_400_BAD_REQUEST)

        if amount < limits['min_topup'] or amount > limits['max_topup']:
            return Response(
                {'message': f"Amount must be between ₹{limits['min_topup']:,} and ₹{limits['max_topup']:,}."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if Decimal(str(request.user.wallet_balance)) + amount > Decimal(str(limits['max_balance'])):
            return Response(
                {'message': f"Wallet balance cannot exceed ₹{limits['max_balance']:,}."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        method = (request.data.get('payment_method') or 'UPI').strip().upper()
        if method not in ('UPI', 'NETBANKING', 'CARD_TOKENIZED'):
            return Response(
                {'message': 'Select a valid payment method (UPI, NetBanking, or Card).'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        gateway_order_id = f"rcp_{uuid.uuid4().hex[:16]}"
        tx = WalletTransaction.objects.create(
            user=request.user,
            tx_type='TOPUP',
            amount=amount,
            balance_after=request.user.wallet_balance,
            status='PENDING',
            payment_method=method,
            gateway_order_id=gateway_order_id,
            description=f'Wallet top-up via {method}',
        )

        return Response(
            {
                'transaction': _serialize_tx(tx),
                'gateway_order_id': gateway_order_id,
                'amount_paise': int(amount * 100),
                'currency': 'INR',
                'provider': 'razorpay' if settings.RAZORPAY_KEY_ID else 'rentit_verified_gateway',
                'key_id': settings.RAZORPAY_KEY_ID or None,
            },
            status=status.HTTP_201_CREATED,
        )


def _finalize_topup_transaction(tx_id_or_order_id, payment_id, signature, user=None):
    with transaction.atomic():
        qs = WalletTransaction.objects.select_for_update()
        tx = qs.filter(gateway_order_id=tx_id_or_order_id).first()
        if not tx:
            return None, ('Payment order not found.', status.HTTP_404_NOT_FOUND)
        if user is not None and tx.user_id != user.user_id:
            return None, ('You are not authorized to verify this transaction.', status.HTTP_403_FORBIDDEN)

        if tx.status == 'SUCCESS':
            return tx, ('Payment already verified.', status.HTTP_200_OK)
        if tx.status == 'FAILED':
            return tx, ('This transaction already failed. Initiate a new payment.', status.HTTP_400_BAD_REQUEST)

        expected_sig = _sign_payment(tx.gateway_order_id, payment_id)
        if not signature or not hmac.compare_digest(expected_sig, str(signature)):
            tx.status = 'FAILED'
            tx.gateway_payment_id = payment_id or ''
            tx.description = f'{tx.description} (Signature verification failed)'
            tx.save(update_fields=['status', 'gateway_payment_id', 'description'])
            return tx, ('Payment signature verification failed.', status.HTTP_400_BAD_REQUEST)

        locked_user = User.objects.select_for_update().get(pk=tx.user_id)
        locked_user.wallet_balance = (locked_user.wallet_balance + tx.amount).quantize(Decimal('0.01'))
        locked_user.save(update_fields=['wallet_balance'])

        tx.status = 'SUCCESS'
        tx.gateway_payment_id = payment_id
        tx.gateway_signature = signature
        tx.balance_after = locked_user.wallet_balance
        tx.verified_at = timezone.now()
        tx.save(update_fields=['status', 'gateway_payment_id', 'gateway_signature', 'balance_after', 'verified_at'])

        Notification.objects.create(
            user=locked_user,
            title=f'Wallet credited: ₹{int(round(float(tx.amount))):,}',
            price_text=f'Balance: ₹{int(round(float(locked_user.wallet_balance))):,}',
            status='Success',
        )
        return tx, ('Wallet credited after payment verification.', status.HTTP_200_OK)


class WalletGatewayConfirmAPIView(APIView):
    """
    Server-side payment gateway checkout processor (used when external Razorpay keys are not configured,
    or to cancel/fail/leave pending a payment session). Never trusts client balance directly.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        gateway_order_id = (request.data.get('gateway_order_id') or '').strip()
        outcome = (request.data.get('outcome') or 'SUCCESS').strip().upper()
        if not gateway_order_id:
            return Response({'message': 'gateway_order_id is required.'}, status=status.HTTP_400_BAD_REQUEST)

        tx = WalletTransaction.objects.filter(gateway_order_id=gateway_order_id, user=request.user).first()
        if not tx:
            return Response({'message': 'Payment session not found.'}, status=status.HTTP_404_NOT_FOUND)
        if tx.status == 'SUCCESS':
            return Response({'message': 'Payment already verified.', 'transaction': _serialize_tx(tx), 'wallet_balance': float(request.user.wallet_balance)})

        if outcome == 'FAILED':
            with transaction.atomic():
                locked = WalletTransaction.objects.select_for_update().get(pk=tx.pk)
                if locked.status == 'PENDING':
                    locked.status = 'FAILED'
                    locked.description = f'{locked.description} (Declined at payment checkout)'
                    locked.save(update_fields=['status', 'description'])
            return Response(
                {'message': 'Payment was declined. Wallet balance unchanged.', 'transaction': _serialize_tx(locked)},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if outcome == 'PENDING':
            return Response(
                {
                    'message': 'Payment is pending confirmation from your bank/UPI app.',
                    'transaction': _serialize_tx(tx),
                    'wallet_balance': float(request.user.wallet_balance),
                },
                status=status.HTTP_202_ACCEPTED,
            )

        if settings.RAZORPAY_KEY_ID:
            return Response(
                {'message': 'Live Razorpay mode requires verifying via /api/wallet/topup/verify with Razorpay signature.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        payment_id = f"pay_{uuid.uuid4().hex[:14]}"
        signature = _sign_payment(gateway_order_id, payment_id)
        updated_tx, (msg, code) = _finalize_topup_transaction(gateway_order_id, payment_id, signature, user=request.user)
        request.user.refresh_from_db()
        return Response(
            {
                'message': msg,
                'transaction': _serialize_tx(updated_tx),
                'wallet_balance': float(request.user.wallet_balance),
            },
            status=code,
        )


class WalletTopupVerifyAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        gateway_order_id = (
            request.data.get('gateway_order_id')
            or request.data.get('razorpay_order_id')
            or ''
        ).strip()
        gateway_payment_id = (
            request.data.get('gateway_payment_id')
            or request.data.get('razorpay_payment_id')
            or ''
        ).strip()
        gateway_signature = (
            request.data.get('gateway_signature')
            or request.data.get('razorpay_signature')
            or ''
        ).strip()

        if not gateway_order_id or not gateway_payment_id or not gateway_signature:
            return Response(
                {'message': 'Payment verification requires order ID, payment ID, and gateway signature.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        tx, (msg, code) = _finalize_topup_transaction(
            gateway_order_id,
            gateway_payment_id,
            gateway_signature,
            user=request.user,
        )
        request.user.refresh_from_db()
        body = {'message': msg, 'wallet_balance': float(request.user.wallet_balance)}
        if tx:
            body['transaction'] = _serialize_tx(tx)
        return Response(body, status=code)


class WalletWebhookAPIView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        webhook_secret = settings.RAZORPAY_WEBHOOK_SECRET
        if not webhook_secret:
            return Response({'message': 'Webhook secret not configured.'}, status=status.HTTP_503_SERVICE_UNAVAILABLE)

        sig = request.headers.get('X-Razorpay-Signature', '')
        expected = hmac.new(webhook_secret.encode('utf-8'), request.body, hashlib.sha256).hexdigest()
        if not sig or not hmac.compare_digest(expected, sig):
            return Response({'message': 'Invalid webhook signature.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            payload = json.loads(request.body.decode('utf-8'))
        except (ValueError, UnicodeDecodeError):
            return Response({'message': 'Invalid JSON payload.'}, status=status.HTTP_400_BAD_REQUEST)

        entity = payload.get('payload', {}).get('payment', {}).get('entity', {})
        order_id = (entity.get('order_id') or '').strip()
        payment_id = (entity.get('id') or '').strip()
        if not order_id or not payment_id:
            return Response({'message': 'Missing order_id or payment_id.'}, status=status.HTTP_400_BAD_REQUEST)

        internal_sig = _sign_payment(order_id, payment_id)
        tx, (msg, code) = _finalize_topup_transaction(order_id, payment_id, internal_sig)
        return Response({'message': msg}, status=code)
