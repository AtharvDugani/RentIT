from django.urls import path
from .views import SupportTicketCreateAPIView

urlpatterns = [
    path('support', SupportTicketCreateAPIView.as_view(), name='support-create'),
    path('support/', SupportTicketCreateAPIView.as_view(), name='support-create-slash'),
]
