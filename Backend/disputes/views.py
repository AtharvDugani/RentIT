from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import SupportTicket


class SupportTicketCreateAPIView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        name = (request.data.get('name') or '').strip()
        email = (request.data.get('email') or '').strip()
        topic = (request.data.get('topic') or 'Rental help').strip()
        message = (request.data.get('message') or '').strip()

        if not name or not email or not message:
            return Response(
                {'message': 'Enter your name, email, and message.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        ticket = SupportTicket.objects.create(
            name=name,
            email=email,
            topic=topic,
            message=message,
        )
        return Response(
            {
                'ticket_id': ticket.ticket_id,
                'message': f'Message received under "{ticket.topic}". We will reply to {ticket.email}.',
            },
            status=status.HTTP_201_CREATED,
        )
