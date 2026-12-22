from django.db import models


class SupportTicket(models.Model):
    STATUS_CHOICES = [
        ('OPEN', 'Open'),
        ('IN_PROGRESS', 'In Progress'),
        ('RESOLVED', 'Resolved'),
    ]

    ticket_id = models.AutoField(primary_key=True)
    name = models.CharField(max_length=120)
    email = models.EmailField()
    topic = models.CharField(max_length=100, default='Rental help')
    message = models.TextField()
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='OPEN')
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Ticket #{self.ticket_id} - {self.topic} ({self.email})"
