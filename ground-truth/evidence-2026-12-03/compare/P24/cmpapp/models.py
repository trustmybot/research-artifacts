from django.db import models


class User(models.Model):
    email = models.EmailField()
    kind = models.CharField(max_length=10)


class Profile(models.Model):
    full_name = models.CharField(max_length=255)
    user = models.OneToOneField(User, models.CASCADE)


class Post(models.Model):
    title = models.CharField(max_length=255)
    user = models.ForeignKey(User, models.CASCADE, related_name="posts")
