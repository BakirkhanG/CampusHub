namespace collegeManagment.Api.Models;

public enum NoticeAudience
{
    All,
    Students,
    Faculty
}

public sealed record Notice(
    Guid Id,
    string Title,
    string Body,
    NoticeAudience Audience,
    DateOnly PublishedOn,
    DateOnly? Expiration,
    bool IsPinned,
    DateTime CreatedAtUtc);
