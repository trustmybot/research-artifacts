exec(open(__file__.replace("sql5.py", "probe.py")).read().split("def show")[0])
qs = Author.objects.annotate(
    rn=FilteredRelation("book__reservation", condition=Q(book__reservation__state="new")),
    rs=FilteredRelation("book__reservation", condition=Q(book__reservation__state="stopped")),
).filter(name="Jane").filter(Q(rn__isnull=False) | Q(rs__isnull=False)).values_list("rn__state", "rs__state")
print(str(qs.query).split("FROM")[1])
